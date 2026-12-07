import LZString from 'lz-string';

import type { MatchLog } from '@/match-history/domain/match-log';

export const HISTORY_KEY = 'dotfield.match-history.v1';
export const MAX_STORED_CHARACTERS = 2_000_000;
export interface HistoryStorage {
  read: () => MatchLog[];
  write: (logs: readonly MatchLog[]) => number;
}
function validLog(value: unknown): value is MatchLog {
  if (!value || typeof value !== 'object') return false;
  const log = value as Partial<MatchLog>;
  return (
    log.format === 'dotfield.match' &&
    log.schemaVersion === 1 &&
    typeof log.matchId === 'string' &&
    typeof log.startedAt === 'string' &&
    !!log.initial &&
    !!log.coverage &&
    Array.isArray(log.coverage.gaps) &&
    Number.isFinite(log.coverage.startMs) &&
    Number.isFinite(log.coverage.endMs) &&
    ['recording', 'finished', 'interrupted'].includes(log.coverage.status) &&
    Array.isArray(log.events) &&
    log.events.every(
      (event, i) =>
        event.seq === i + 1 &&
        Number.isFinite(event.atMs) &&
        typeof event.kind === 'string' &&
        !!event.data,
    ) &&
    Array.isArray(log.notes) &&
    log.notes.every((note) => typeof note.text === 'string') &&
    typeof log.sent === 'boolean' &&
    Number.isFinite(log.revision) &&
    (log.result === null ||
      (typeof log.result === 'object' && typeof log.result.status === 'string'))
  );
}
export function localHistory(storage: Pick<Storage, 'getItem' | 'setItem'>): HistoryStorage {
  const compressed = new WeakMap<MatchLog, string>();
  return {
    read() {
      const raw = storage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const saved: unknown = JSON.parse(raw);
      const value: unknown = Array.isArray(saved)
        ? saved
        : saved &&
            typeof saved === 'object' &&
            'encoding' in saved &&
            saved.encoding === 'lz-string-utf16' &&
            'matches' in saved &&
            Array.isArray(saved.matches)
          ? saved.matches.map((match: unknown) => {
              if (typeof match !== 'string') throw new Error('Invalid compressed match.');
              return JSON.parse(LZString.decompressFromUTF16(match));
            })
          : null;
      if (!Array.isArray(value) || !value.every(validLog))
        throw new Error('Saved history cannot be read. Existing data was not overwritten.');
      return value;
    },
    write(logs) {
      const matches = logs.map((log) => {
        let encoded = compressed.get(log);
        if (encoded === undefined) {
          encoded = LZString.compressToUTF16(JSON.stringify(log));
          compressed.set(log, encoded);
        }
        return encoded;
      });
      const raw = JSON.stringify({ encoding: 'lz-string-utf16', matches });
      if (raw.length > MAX_STORED_CHARACTERS)
        throw new Error('Compressed history storage limit reached.');
      storage.setItem(HISTORY_KEY, raw);
      return raw.length;
    },
  };
}
