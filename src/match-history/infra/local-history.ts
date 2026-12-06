import type { MatchLog } from '@/match-history/domain/match-log';

export const HISTORY_KEY = 'dotfield.match-history.v1';
export interface HistoryStorage {
  read: () => MatchLog[];
  write: (logs: readonly MatchLog[]) => void;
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
  return {
    read() {
      const raw = storage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const value: unknown = JSON.parse(raw);
      if (!Array.isArray(value) || !value.every(validLog))
        throw new Error('Saved history cannot be read. Existing data was not overwritten.');
      return value;
    },
    write(logs) {
      storage.setItem(HISTORY_KEY, JSON.stringify(logs));
    },
  };
}
