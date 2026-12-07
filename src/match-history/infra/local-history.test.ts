import { describe, expect, it } from 'vitest';

import { createHistoryStore } from '@/match-history/app/history-store';

import { HISTORY_KEY, localHistory, MAX_STORED_CHARACTERS } from './local-history';

describe('history persistence boundary', () => {
  it('round-trips real records and Sent metadata', () => {
    const data = new Map<string, string>();
    const storage = localHistory({
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
    });
    const store = createHistoryStore(storage, 'test');
    store.start({ territories: [] });
    store.interrupt();
    const id = store.getSnapshot().activeId!;
    store.markSent(store.selection([id]));
    store.dispose();

    const restored = createHistoryStore(storage, 'test');
    expect(restored.getSnapshot().logs[0]).toMatchObject({
      matchId: id,
      sent: true,
      gameVersion: 'test',
    });
  });
  it('compresses a multi-game archive beyond the old limit without losing export data', () => {
    let raw = '[]';
    const storage = localHistory({
      getItem: () => raw,
      setItem: (_key, value) => {
        if (value.length > 2_000_000) throw new Error('quota');
        raw = value;
      },
    });
    const store = createHistoryStore(storage, 'test');
    for (let match = 0; match < 10; match++) {
      store.start({ map: 'river', match });
      for (let turn = 0; turn < 1200; turn++)
        for (const factionId of ['enemy', 'enemy-2', 'enemy-3'])
          store.event({
            atMs: turn * 1000,
            kind: 'command',
            origin: 'ai',
            factionId,
            data: {
              commandId: `match-${match}-${factionId}-${turn}`,
              action: { type: 'ground', sourceId: 'city-1', targetId: 'city-23' },
              accepted: true,
              transferIds: [turn * 3, turn * 3 + 1, turn * 3 + 2],
            },
          });
      store.event({
        atMs: 1_200_000,
        kind: 'match-result',
        origin: 'simulation',
        factionId: 'player',
        data: { status: 'victory', winner: 'player', reason: 'conquest' },
      });
    }

    const logs = store.getSnapshot().logs;
    expect(JSON.stringify(logs).length).toBeGreaterThan(1_500_000);
    expect(store.getSnapshot().warning).toBe('');
    expect(logs).toHaveLength(10);
    expect(logs.every((log) => log.coverage.complete)).toBe(true);
    expect(logs.every((log) => log.events.length === 3601)).toBe(true);
    expect(raw.length).toBeLessThan(1_500_000);
    expect(storage.read()).toEqual(logs);
    const selection = store.selection(logs.map((log) => log.matchId));
    expect(selection.matches.every((log) => log.events.length === 3601)).toBe(true);
    store.dispose();
  });
  it('preserves existing uncompressed history when rewriting it in compressed form', () => {
    let raw = '[]';
    const storage = localHistory({
      getItem: () => raw,
      setItem: (_key, value) => {
        raw = value;
      },
    });
    const store = createHistoryStore(storage, 'test');
    store.start({ map: 'river' });
    store.interrupt();
    const logs = structuredClone(store.getSnapshot().logs);
    raw = JSON.stringify(logs);

    const restored = createHistoryStore(storage, 'test');
    restored.note(logs[0].matchId, 'Still here');

    expect(raw.length).toBeLessThan(JSON.stringify(restored.getSnapshot().logs).length);
    expect(storage.read()[0]).toMatchObject({
      matchId: logs[0].matchId,
      notes: [{ text: 'Still here' }],
    });
    store.dispose();
    restored.dispose();
  });
  it('rejects compressed budget overflow without replacing the saved prefix', () => {
    let raw = '[]';
    const storage = localHistory({
      getItem: () => raw,
      setItem: (_key, value) => {
        raw = value;
      },
    });
    const store = createHistoryStore(storage, 'test');
    store.start({ map: 'river' });
    store.interrupt();
    const prefix = raw;
    const logs = storage.read();
    const encodedSize = JSON.stringify(JSON.parse(raw).matches[0]).length;
    const count = Math.ceil(MAX_STORED_CHARACTERS / encodedSize) + 1;

    expect(() => storage.write(Array.from({ length: count }, () => logs[0]))).toThrow(
      'Compressed history storage limit reached',
    );

    expect(raw).toBe(prefix);
    expect(storage.read()).toEqual(logs);
    store.dispose();
  });
  it.each([
    { encoding: 'lz-string-utf16', matches: ['broken'] },
    { encoding: 'lz-string-utf16', matches: [42] },
    { encoding: 'unknown', matches: [] },
  ])('does not overwrite unreadable compressed history: %j', (value) => {
    let raw = JSON.stringify(value);
    const prefix = raw;
    const store = createHistoryStore(
      localHistory({
        getItem: () => raw,
        setItem: (_key, next) => {
          raw = next;
        },
      }),
      'test',
    );

    store.start({ map: 'river' });
    store.dispose();

    expect(raw).toBe(prefix);
    expect(store.getSnapshot().warning).toContain('unavailable');
  });
  it('does not overwrite malformed history when gameplay starts', () => {
    let raw = '{"broken":true}';
    const store = createHistoryStore(
      localHistory({
        getItem: () => raw,
        setItem: (_key, value) => {
          raw = value;
        },
      }),
      'test',
    );
    store.start({ territories: [] });
    store.flush();

    expect(raw).toBe('{"broken":true}');
    expect(store.getSnapshot().warning).toContain('unavailable');
    expect(store.getSnapshot().logs).toHaveLength(1);
    store.interrupt();
    store.removeAll();
    expect(localHistory({ getItem: () => raw, setItem: () => {} }).read()).toEqual([]);
    expect(HISTORY_KEY).toContain('match-history');
  });
});
