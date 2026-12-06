import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createHistoryStore, type HistoryStore } from './history-store';

let saved = '[]';
let fail = false;
let store: HistoryStore;
const storage = {
  read: () => JSON.parse(saved),
  write: (value: unknown) => {
    if (fail) throw new Error('quota');
    saved = JSON.stringify(value);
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
