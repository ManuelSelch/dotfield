import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { GameEvent } from '@/game/events';

import { createHistoryStore, type HistoryStore, MAX_HISTORY_CHARACTERS } from './history-store';

let saved: string;
let store: HistoryStore;
let quota: boolean;
const storage = {
  read: () => JSON.parse(saved),
  write: (logs: unknown) => {
    if (quota) throw new Error('quota');
    saved = JSON.stringify(logs);
    return saved.length;
  },
};
function wait(atMs: number, factionId = 'enemy', latency = 20): GameEvent {
  return {
    atMs,
    kind: 'ai-decision',
    origin: 'ai',
    factionId,
    data: {
      decisionId: `decision-${atMs}`,
      evaluatedAtMs: atMs - 10,
      returnedAtMs: atMs,
      workerLatencyMs: latency,
      action: null,
      rationale: { viableCount: 0, blockedCount: 12, blockers: [{ reason: 'reserve', count: 12 }] },
    },
  };
}
const events = () => store.getSnapshot().logs[0].events;
beforeEach(() => {
  saved = '[]';
  quota = false;
  store = createHistoryStore(storage, 'test-version');
  store.start({ map: 'one' });
});
afterEach(() => store.dispose());

describe('repeated AI waits', () => {
  it('summarizes bounded intervals independently across interleaved factions', () => {
    store.event(wait(1000));
    store.event(wait(1500, 'enemy-2', 30));
    store.event(wait(4000, 'enemy', 40));
    store.event(wait(5000, 'enemy-2', 10));
    store.event(wait(11_000));

    expect(events()).toHaveLength(3);
    expect(events()[0]).toMatchObject({
      atMs: 1000,
      seq: 1,
      data: {
        rationale: { blockedCount: 24 },
        wait: {
          count: 2,
          startMs: 1000,
          endMs: 4000,
          durationMs: 3000,
          workerLatencyMs: { count: 2, totalMs: 60, minMs: 20, maxMs: 40 },
        },
      },
    });
    expect(events()[1].data.wait).toMatchObject({ count: 2, durationMs: 3500 });
    expect(events()[2].data.wait).toBeUndefined();
    expect(store.getSnapshot().logs[0].coverage.endMs).toBe(11_000);
  });

  it('aggregates changing blocker counts and reasons rather than treating every evaluation as a new wait', () => {
    store.event(wait(1000));
    const changed = wait(2000);
    changed.data.rationale = {
      viableCount: 2,
      blockedCount: 5,
      blockers: [
        { reason: 'reserve', count: 3 },
        { reason: 'budget', scope: 'decision', count: 2 },
      ],
    };
    store.event(changed);

    expect(events()).toHaveLength(1);
    expect(events()[0].data.wait).toMatchObject({ count: 2 });
    expect(events()[0].data.rationale).toMatchObject({
      viableCount: 2,
      blockedCount: 17,
      blockers: [
        { reason: 'reserve', count: 15 },
        { reason: 'budget', scope: 'decision', count: 2 },
      ],
    });
  });

  it.each([false, true])(
    'never merges recognized and opaque rationale shapes (opaque first %s)',
    (opaqueFirst) => {
      const valid = wait(1000);
      const opaque = { ...wait(2000), data: { ...wait(2000).data, rationale: {} } };
      for (const [index, event] of (opaqueFirst ? [opaque, valid] : [valid, opaque]).entries())
        store.event({ ...event, atMs: 1000 + index * 1000 });

      expect(events()).toHaveLength(2);
      expect(events().map((event) => event.data.rationale)).toEqual(
        opaqueFirst ? [{}, valid.data.rationale] : [valid.data.rationale, {}],
      );
    },
  );

  it('retains singleton diagnostics without adding aggregation overhead', () => {
    const event = wait(1000);
    store.event(event);

    expect(events()[0]).toEqual({ ...event, seq: 1 });
  });

  it('preserves changed opaque diagnostic data, actions, commands, errors and rejected outcomes', () => {
    store.event(wait(0));
    store.event({ ...wait(100), data: { ...wait(100).data, rationale: { blockers: ['new'] } } });
    store.event(wait(200));
    for (const kind of ['ai-error', 'ai-dropped', 'command', 'ai-applied']) {
      store.event({
        atMs: 300,
        kind,
        origin: 'ai',
        factionId: 'enemy',
        data: { outcome: 'rejected' },
      });
      store.event(wait(400));
    }
    store.event({ ...wait(500), data: { action: { type: 'ground' } } });
    store.event(wait(600));

    expect(events()).toHaveLength(13);
    expect(
      events()
        .filter((event) => event.kind !== 'ai-decision')
        .map((event) => event.kind),
    ).toEqual(['ai-error', 'ai-dropped', 'command', 'ai-applied']);
    expect(events().map((event) => event.seq)).toEqual(events().map((_, i) => i + 1));
  });

  it('keeps exports immutable and invalidates sent revisions on an aggregate update', () => {
    store.event(wait(1000));
    const id = store.getSnapshot().activeId!;
    const exported = store.selection([id]);
    store.markSent(exported);
    expect(store.getSnapshot().logs[0].sent).toBe(true);

    store.event(wait(2000));
    store.markSent(exported);

    expect(exported.matches[0].events[0].data.wait).toBeUndefined();
    expect(events()[0].data.wait).toMatchObject({ count: 2 });
    expect(store.getSnapshot().logs[0].sent).toBe(false);
  });

  it('seals checkpoint prefixes, reloads without gaps and starts a fresh interval', () => {
    store.event(wait(1000));
    store.event(wait(2000));
    const checkpoint = store.checkpoint(2000)!;
    store.dispose();
    store = createHistoryStore(storage, 'test-version');
    store.start({}, 2000, checkpoint, true);
    store.event(wait(2000));
    store.event(wait(3000));
    store.flush();

    expect(events()).toHaveLength(2);
    expect(events()[0].data.wait).toMatchObject({ count: 2, endMs: 2000 });
    expect(events()[1].data.wait).toMatchObject({ count: 2, endMs: 3000 });
    expect(store.getSnapshot().logs).toHaveLength(1);
    expect(store.getSnapshot().logs[0].coverage.gaps).toEqual([]);
    expect(JSON.parse(saved)[0].events).toEqual(events());
  });

  it('does not mutate a checkpoint prefix even without a reload', () => {
    store.event(wait(1000));
    store.checkpoint(1000);
    store.event(wait(1000));

    expect(events()).toHaveLength(2);
  });

  it('does not resume a stale checkpoint after a same-time wait', () => {
    store.event(wait(1000));
    const checkpoint = store.checkpoint(1000)!;
    store.event(wait(1000));
    store.dispose();
    store = createHistoryStore(storage, 'test-version');
    store.start({}, 1000, checkpoint, true);

    expect(store.getSnapshot().logs).toHaveLength(2);
    expect(store.getSnapshot().logs[0].coverage.gaps).toContain('earlier-events-unavailable');
    expect(store.getSnapshot().logs[1].events).toHaveLength(2);
  });

  it('reports missing latency explicitly and does not invent observations for invalid values', () => {
    const event = wait(1000);
    delete event.data.workerLatencyMs;
    store.event(event);
    store.event(wait(2000, 'enemy', NaN));
    store.event(wait(3000, 'enemy', -1));

    expect(events()[0].data.wait).toMatchObject({ count: 3, workerLatencyMs: null });
    store.event(wait(4000, 'enemy', 0));
    expect(events()[0].data.wait).toMatchObject({
      count: 4,
      workerLatencyMs: { count: 1, totalMs: 0, minMs: 0, maxMs: 0 },
    });
  });

  it('retains the available aggregate on quota failure and stops recording explicitly', () => {
    store.event(wait(1000));
    store.event(wait(2000));
    quota = true;
    store.flush();
    store.event(wait(3000));

    expect(events()[0].data.wait).toMatchObject({ count: 2 });
    expect(store.getSnapshot().warning).toContain('could not be saved');
    expect(store.getSnapshot().logs[0].coverage).toMatchObject({
      status: 'interrupted',
      complete: false,
    });
  });

  it('accounts only for aggregate growth near the budget and rejects an oversized append intact', () => {
    store.interrupt();
    store.removeAll();
    store.start({ padding: 'x'.repeat(MAX_HISTORY_CHARACTERS - 7000) });
    store.event(wait(1000));
    for (let count = 0; count < 10_000; count++) store.event(wait(1000));

    expect(events()).toHaveLength(1);
    expect(events()[0].data.wait).toMatchObject({ count: 10_001 });
    expect(store.getSnapshot().warning).not.toContain('interrupted');
    const prefix = structuredClone(events());
    store.event({
      atMs: 2000,
      kind: 'command',
      origin: 'player',
      factionId: 'player',
      data: { padding: 'x'.repeat(4000) },
    });

    expect(events()).toEqual(prefix);
    expect(store.getSnapshot().warning).toContain('Log storage limit reached');
    expect(store.getSnapshot().logs[0].coverage.status).toBe('interrupted');
    store.flush();
    expect(saved.length).toBeLessThan(MAX_HISTORY_CHARACTERS);
    expect(JSON.parse(saved)[0].events).toEqual(prefix);
  });

  it('checks aggregate replacement growth against the remaining budget', () => {
    store.interrupt();
    store.removeAll();
    store.start({ padding: 'x'.repeat(MAX_HISTORY_CHARACTERS - 8000) });
    store.event(wait(1000));
    const id = store.getSnapshot().activeId!;
    store.note(id, 'x');
    store.note(id, 'x'.repeat(1 + MAX_HISTORY_CHARACTERS - 4100 - saved.length));
    expect(saved.length).toBe(MAX_HISTORY_CHARACTERS - 4100);

    store.event(wait(2000, 'enemy', 1e100));

    expect(events()[0].data.wait).toBeUndefined();
    expect(events()[0].atMs).toBe(1000);
    expect(store.getSnapshot().warning).toContain('Log storage limit reached');
    expect(store.getSnapshot().logs[0].coverage.status).toBe('interrupted');
  });

  it('counts cumulative event growth against the budget without waiting for a flush', () => {
    store.interrupt();
    store.removeAll();
    store.start({ padding: 'x'.repeat(MAX_HISTORY_CHARACTERS - 6000) });
    for (let faction = 0; faction < 10; faction++) store.event(wait(1000, `enemy-${faction}`));

    expect(store.getSnapshot().warning).toContain('Log storage limit reached');
    expect(store.getSnapshot().logs[0].coverage.status).toBe('interrupted');
    expect(events().length).toBeGreaterThan(0);
    expect(events().length).toBeLessThan(10);
    store.flush();
    expect(saved.length).toBeLessThan(MAX_HISTORY_CHARACTERS);
  });

  it('does not merge across a sampled-out action or a global tactical change', () => {
    const action = { ...wait(0), data: { action: { type: 'ground' } } };
    store.event(action);
    store.event(wait(1000));
    store.event({ ...action, atMs: 2000 });
    store.event(wait(3000));
    store.event({
      atMs: 4000,
      kind: 'capture',
      origin: 'simulation',
      factionId: 'player',
      data: {},
    });
    store.event(wait(5000));

    expect(events().map((event) => event.kind)).toEqual([
      'ai-decision',
      'ai-decision',
      'ai-decision',
      'capture',
      'ai-decision',
    ]);
    expect(
      events().filter((event) => event.kind === 'ai-decision' && !event.data.action),
    ).toHaveLength(3);
    expect(events().every((event) => !event.data.wait)).toBe(true);
  });

  it('saves over 90% of a three-minute noisy game without losing commands or coverage', () => {
    let rawSize = 0;
    for (let atMs = 0; atMs < 180_000; atMs += 200)
      for (const faction of ['enemy', 'enemy-2', 'enemy-3']) {
        const event = wait(atMs, faction);
        // Real decisions vary continuously; identical fixture diagnostics must
        // not be the only case that benefits from bounded aggregation.
        event.data.rationale = {
          viableCount: (atMs / 200) % 4,
          blockedCount: 12 + ((atMs / 200) % 7),
          blockers: [
            {
              reason: atMs % 400 ? 'reserve' : 'budget',
              scope: 'decision',
              count: 12 + ((atMs / 200) % 7),
            },
          ],
        };
        rawSize += JSON.stringify(event).length;
        store.event(event);
      }
    store.event({
      atMs: 180_000,
      kind: 'command',
      origin: 'ai',
      factionId: 'enemy',
      data: { accepted: false },
    });
    store.event({
      atMs: 180_000,
      kind: 'match-result',
      origin: 'simulation',
      factionId: 'player',
      data: { status: 'victory' },
    });

    expect(events()).toHaveLength(56);
    expect(saved.length).toBeLessThan(rawSize * 0.1);
    expect(store.getSnapshot().warning).toBe('');
    expect(store.getSnapshot().logs[0].coverage).toMatchObject({ complete: true, endMs: 180_000 });
  });
});
