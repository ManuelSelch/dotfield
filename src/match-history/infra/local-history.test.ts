import { describe, expect, it } from 'vitest';

import { createHistoryStore } from '@/match-history/app/history-store';

import { HISTORY_KEY, localHistory } from './local-history';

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
    expect(JSON.parse(raw)).toEqual([]);
    expect(HISTORY_KEY).toContain('match-history');
  });
});
