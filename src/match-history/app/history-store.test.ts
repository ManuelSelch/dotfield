import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MAX_STORED_CHARACTERS } from '@/match-history/infra/local-history';

import { createHistoryStore, type HistoryStore } from './history-store';

let saved = '[]';
let fail = false;
let store: HistoryStore;
const storage = {
  read: () => JSON.parse(saved),
  write: (value: unknown) => {
    if (fail) throw new Error('quota');
    saved = JSON.stringify(value);
    return saved.length;
  },
};
beforeEach(() => {
  saved = '[]';
  fail = false;
  store = createHistoryStore(storage, 'test-version');
});
afterEach(() => store.dispose());
describe('local match history', () => {
  it('retains multiple matches and notes across a reload', () => {
    store.start({ map: 'one' });
    store.event({
      atMs: 1000,
      kind: 'match-result',
      origin: 'simulation',
      factionId: 'player',
      data: { status: 'victory', winner: 'player', reason: 'conquest' },
    });
    const id = store.getSnapshot().activeId!;
    store.note(id, 'Bridge mattered');
    store.start({ map: 'two' });
    store.interrupt();
    store.flush();

    const restored = createHistoryStore(storage, 'test-version');
    expect(restored.getSnapshot().logs).toHaveLength(2);
    expect(restored.getSnapshot().logs.find((log) => log.matchId === id)?.notes[0].text).toBe(
      'Bridge mattered',
    );
  });
  it('omits troop-batch noise without exhausting storage or losing the match result', () => {
    store.start({ map: 'one' });
    const id = store.getSnapshot().activeId!;

    for (let batch = 0; batch < 10_000; batch++)
      for (const kind of ['departure', 'arrival'])
        store.event({
          atMs: batch,
          kind,
          origin: 'simulation',
          factionId: 'player',
          data: { transferId: batch, sourceId: 'a', targetId: 'b', units: 5 },
        });

    expect(store.getSnapshot().logs[0].events).toEqual([]);
    expect(store.getSnapshot().logs[0].revision).toBe(0);
    expect(store.getSnapshot().warning).toBe('');
    expect(store.getSnapshot().logs[0].coverage.status).toBe('recording');

    store.event({
      atMs: 10_000,
      kind: 'capture',
      origin: 'simulation',
      factionId: 'player',
      data: { cityId: 'b', oldOwner: 'enemy', newOwner: 'player', transferId: 9999 },
    });
    store.event({
      atMs: 10_000,
      kind: 'match-result',
      origin: 'simulation',
      factionId: 'player',
      data: { status: 'victory', winner: 'player', reason: 'conquest' },
    });

    const log = store.selection([id]).matches[0];
    expect(log.events.map(({ kind, seq }) => [kind, seq])).toEqual([
      ['capture', 1],
      ['match-result', 2],
    ]);
    expect(log.coverage).toMatchObject({ status: 'finished', complete: true, endMs: 10_000 });
    expect(log.result?.status).toBe('victory');
    expect(JSON.parse(saved)[0].events).toEqual(log.events);
  });
  it.each(['match-start', 'command', 'capture', 'conversion', 'ai-error', 'ai-dropped'])(
    'retains tactical and diagnostic events: %s',
    (kind) => {
      store.start({ map: 'one' });
      const event = {
        atMs: 100,
        kind,
        origin: 'simulation' as const,
        factionId: 'player',
        data: { detail: 'preserved' },
      };

      store.event(event);
      store.flush();

      expect(JSON.parse(saved)[0].events).toEqual([{ ...event, seq: 1 }]);
    },
  );
  it('samples successful AI diagnostics per faction while preserving commands and failures', () => {
    store.start({ map: 'one' });
    const decision = (atMs: number, factionId = 'enemy', action: unknown = { type: 'ground' }) =>
      store.event({
        atMs,
        kind: 'ai-decision',
        origin: 'ai',
        factionId,
        data: { action, decisionId: `decision-${atMs}` },
      });

    decision(1000);
    decision(2000);
    decision(2000, 'enemy-2');
    decision(3000, 'enemy', null);
    decision(31_000);
    for (const outcome of ['applied', 'no-command', 'rejected', 'inactive'])
      store.event({
        atMs: 32_000,
        kind: 'ai-applied',
        origin: 'ai',
        factionId: 'enemy',
        data: { outcome },
      });
    store.event({ atMs: 33_000, kind: 'ai-request', origin: 'ai', factionId: 'enemy', data: {} });
    store.event({
      atMs: 33_000,
      kind: 'command',
      origin: 'ai',
      factionId: 'enemy',
      data: { accepted: true },
    });

    const events = store.getSnapshot().logs[0].events;
    expect(
      events.filter((event) => event.kind === 'ai-decision').map((event) => event.atMs),
    ).toEqual([1000, 2000, 3000, 31_000]);
    expect(
      events.filter((event) => event.kind === 'ai-applied').map((event) => event.data.outcome),
    ).toEqual(['rejected', 'inactive']);
    expect(events.some((event) => event.kind === 'ai-request')).toBe(false);
    expect(events.at(-1)?.kind).toBe('command');
    expect(events.map((event) => event.seq)).toEqual(events.map((_, index) => index + 1));
  });
  it('keeps three busy six-minute matches below the warning budget', () => {
    for (let match = 0; match < 3; match++) {
      store.start({ map: 'river' });
      for (let turn = 0; turn < 270; turn++) {
        const atMs = turn * 1300;
        const decisionId = `00000000-0000-4000-8000-000000000001-${turn}`;
        const action = {
          type: 'ground',
          sourceId: 'city-1',
          targetId: 'city-23',
          kind: 'reinforce',
          score: 78.9,
        };
        store.event({
          atMs,
          kind: 'ai-request',
          origin: 'ai',
          factionId: 'enemy',
          data: { decisionId, evaluatedAtMs: atMs },
        });
        store.event({
          atMs,
          kind: 'ai-decision',
          origin: 'ai',
          factionId: 'enemy',
          data: {
            decisionId,
            evaluatedAtMs: atMs,
            returnedAtMs: atMs,
            workerLatencyMs: 1500,
            action,
            rationale: {
              viableCount: 14,
              blockedCount: 330,
              blockers: Array.from({ length: 14 }, () => ({
                reason: 'forecast-cannot-capture',
                count: 25,
                scope: 'route',
              })),
            },
          },
        });
        for (const origin of ['ai', 'player', 'player'] as const)
          store.event({
            atMs,
            kind: 'command',
            origin,
            factionId: origin === 'ai' ? 'enemy' : 'player',
            data: {
              commandId: `00000000-0000-4000-8000-000000000002-${turn}`,
              decisionId: origin === 'ai' ? decisionId : null,
              action,
              mission: 'reinforce',
              accepted: true,
              reason: null,
              transferIds: [1, 2, 3, 4, 5, 6, 7],
              replacedTransferIds: [],
              tripId: null,
            },
          });
        store.event({
          atMs,
          kind: 'ai-applied',
          origin: 'ai',
          factionId: 'enemy',
          data: { decisionId, outcome: 'applied', appliedAtMs: atMs },
        });
      }
      store.event({
        atMs: 360_000,
        kind: 'match-result',
        origin: 'simulation',
        factionId: 'player',
        data: { status: 'victory', winner: 'player', reason: 'conquest' },
      });
    }

    expect(store.getSnapshot().warning).toBe('');
    expect(saved.length).toBeLessThan(1_200_000);
    expect(store.getSnapshot().logs.every((log) => log.coverage.complete)).toBe(true);
    expect(
      store
        .getSnapshot()
        .logs.every((log) => log.events.filter((event) => event.kind === 'command').length === 810),
    ).toBe(true);
  });
  it('resumes AI diagnostic sampling from persisted events', () => {
    store.start({ map: 'one' });
    const decision = {
      atMs: 1000,
      kind: 'ai-decision',
      origin: 'ai' as const,
      factionId: 'enemy',
      data: { action: { type: 'ground' } },
    };
    store.event(decision);
    const checkpoint = store.checkpoint(2000)!;
    store.dispose();
    store = createHistoryStore(storage, 'test-version');
    store.start({ map: 'one' }, 2000, checkpoint, true);

    store.event({ ...decision, atMs: 3000 });
    store.event({ ...decision, atMs: 31_000 });

    expect(store.getSnapshot().logs[0].events.map((event) => event.atMs)).toEqual([1000, 31_000]);
  });
  it('resumes a checkpoint after omitted batch traffic without creating partial coverage', () => {
    store.start({ map: 'one' });
    store.event({
      atMs: 100,
      kind: 'arrival',
      origin: 'simulation',
      factionId: 'player',
      data: { transferId: 1, units: 5 },
    });
    const checkpoint = store.checkpoint(500)!;
    store.dispose();

    store = createHistoryStore(storage, 'test-version');
    store.start({ map: 'one' }, 500, checkpoint, true);

    expect(checkpoint.seq).toBe(0);
    expect(store.getSnapshot().logs).toHaveLength(1);
    expect(store.getSnapshot().logs[0].coverage).toMatchObject({
      status: 'recording',
      endMs: 500,
      gaps: [],
    });
  });
  it('export is immutable and only explicit confirmation marks the exported revision sent', () => {
    store.start({ map: 'one' });
    const id = store.getSnapshot().activeId!;
    const selection = store.selection([id]);
    expect(store.getSnapshot().logs[0].sent).toBe(false);

    store.note(id, 'Changed after export');
    store.markSent(selection);
    expect(store.getSnapshot().logs[0].sent).toBe(false);
    expect(selection.matches[0].notes).toEqual([]);

    store.markSent(store.selection([id]));
    expect(store.getSnapshot().logs[0].sent).toBe(true);
    store.note(id, 'New observation');
    expect(store.getSnapshot().logs[0].sent).toBe(false);
  });
  it('resumes only a matching saved checkpoint; otherwise retains history and starts partial coverage', () => {
    store.start({ map: 'one' });
    const checkpoint = store.checkpoint(500)!;
    store.flush();
    const restored = createHistoryStore(storage, 'test-version');
    restored.start({ map: 'one' }, 500, checkpoint);
    expect(restored.getSnapshot().logs).toHaveLength(1);
    restored.event({ atMs: 600, kind: 'command', origin: 'player', factionId: 'player', data: {} });
    restored.flush();

    const mismatched = createHistoryStore(storage, 'test-version');
    mismatched.start({ map: 'one' }, 500, checkpoint);
    expect(mismatched.getSnapshot().logs).toHaveLength(2);
    expect(mismatched.getSnapshot().logs[0].coverage.complete).toBe(false);
    expect(mismatched.getSnapshot().logs[0].coverage.gaps.length).toBeGreaterThan(0);
  });
  it('restoring at game time zero without a checkpoint is explicitly partial', () => {
    store.start({ map: 'one' }, 0, undefined, true);
    expect(store.getSnapshot().logs[0].coverage.gaps).toContain('earlier-events-unavailable');
  });
  it('failed deletion retains the visible archive for recovery', () => {
    store.start({ map: 'one' });
    store.interrupt();
    fail = true;

    store.removeAll();

    expect(store.getSnapshot().logs).toHaveLength(1);
    expect(store.getSnapshot().warning).toContain('could not be deleted');
  });
  it('restoring an incompatible checkpoint never downgrades a completed historical match', () => {
    store.start({ map: 'one' });
    store.event({
      atMs: 1000,
      kind: 'match-result',
      origin: 'simulation',
      factionId: 'player',
      data: { status: 'victory', winner: 'player', reason: 'conquest' },
    });
    const checkpoint = store.checkpoint(1000)!;
    store.flush();
    const updated = createHistoryStore(storage, 'new-version');

    updated.start({ map: 'one' }, 1000, checkpoint, true);

    expect(updated.getSnapshot().logs).toHaveLength(2);
    expect(updated.getSnapshot().logs[1].coverage).toMatchObject({
      status: 'finished',
      complete: true,
    });
    expect(updated.getSnapshot().logs[0].coverage.complete).toBe(false);
    updated.dispose();
  });
  it('warns about compressed storage pressure even when the raw log is small', () => {
    store.dispose();
    store = createHistoryStore(
      {
        read: storage.read,
        write: (logs) => {
          storage.write(logs);
          return MAX_STORED_CHARACTERS * 0.81;
        },
      },
      'test-version',
    );

    store.start({ map: 'river' });

    expect(saved.length).toBeLessThan(1000);
    expect(store.getSnapshot().warning).toContain('nearly full');
    expect(store.getSnapshot().logs[0].coverage.status).toBe('recording');
  });
  it('storage failure keeps exportable events and warns without throwing', () => {
    store.start({ map: 'one' });
    fail = true;
    store.event({
      atMs: 10,
      kind: 'capture',
      origin: 'simulation',
      factionId: 'player',
      data: { cityId: 'a' },
    });
    expect(() => store.flush()).not.toThrow();
    expect(store.getSnapshot().warning).toContain('Export');
    expect(store.selection([store.getSnapshot().activeId!]).matches[0].events).toHaveLength(1);
  });
});
