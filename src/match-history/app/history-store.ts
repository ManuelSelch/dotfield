import type { GameEvent } from '@/game/events';
import type { ExportSelection, LogCheckpoint, MatchLog } from '@/match-history/domain/match-log';
import { selectForExport } from '@/match-history/domain/match-log';
import type { HistoryStorage } from '@/match-history/infra/local-history';

export interface HistorySnapshot {
  logs: readonly MatchLog[];
  warning: string;
  activeId: string | null;
}
const MAX_CHARACTERS = 1_500_000;
export function createHistoryStore(storage: HistoryStorage, version: string) {
  let snapshot: HistorySnapshot = { logs: [], warning: '', activeId: null };
  let readFailed = false;
  try {
    snapshot.logs = storage.read();
  } catch {
    readFailed = true;
    snapshot.warning =
      'Saved history is unavailable. Export recoverable logs before clearing browser data. Logging is not durable.';
  }
  const listeners = new Set<() => void>();
  const lastAiDiagnostic = new Map<string | null, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let size = JSON.stringify(snapshot.logs).length;
  function publish() {
    snapshot = { ...snapshot, logs: [...snapshot.logs] };
    for (const listener of listeners) listener();
  }
  function active() {
    return snapshot.logs.find((log) => log.matchId === snapshot.activeId);
  }
  function update(id: string, change: (log: MatchLog) => MatchLog) {
    snapshot.logs = snapshot.logs.map((log) => (log.matchId === id ? change(log) : log));
  }
  function failure(message: string) {
    snapshot.warning = message;
    const log = active();
    if (log && log.coverage.status === 'recording')
      update(log.matchId, (item) => ({
        ...item,
        revision: item.revision + 1,
        sent: false,
        coverage: {
          ...item.coverage,
          status: 'interrupted',
          complete: false,
          gaps: [...item.coverage.gaps, 'local-storage-failure'],
        },
      }));
    publish();
  }
  function flush() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (readFailed) return;
    try {
      size = JSON.stringify(snapshot.logs).length;
      if (size > MAX_CHARACTERS) {
        failure(
          'Log storage limit reached. Export logs, then delete them to free space. Logging interrupted.',
        );
        return;
      }
      storage.write(snapshot.logs);
      if (size > MAX_CHARACTERS * 0.8) {
        snapshot.warning = 'Log storage nearly full. Export logs, then delete them to free space.';
        publish();
      }
    } catch {
      failure(
        'Logs could not be saved. Export now to keep the available events. Logging interrupted.',
      );
    }
  }
  function schedule() {
    if (timer === null)
      timer = setTimeout(() => {
        flush();
        publish();
      }, 1000);
  }
  function event(event: GameEvent) {
    // Commands already describe successful actions. Keep a periodic diagnostic,
    // every wait and abnormal outcome, not three lifecycle events per AI turn.
    if (event.kind === 'departure' || event.kind === 'arrival' || event.kind === 'ai-request')
      return;
    if (
      event.kind === 'ai-applied' &&
      (event.data.outcome === 'applied' || event.data.outcome === 'no-command')
    )
      return;
    const log = active();
    if (!log || log.coverage.status !== 'recording') return;
    if (event.kind === 'ai-decision' && event.data.action) {
      const previous = lastAiDiagnostic.get(event.factionId);
      if (previous !== undefined && event.atMs - previous < 30_000) return;
      lastAiDiagnostic.set(event.factionId, event.atMs);
    }
    const copy = structuredClone(event);
    if (size + JSON.stringify(copy).length > MAX_CHARACTERS - 4096) {
      failure('Log storage limit reached. Export logs, then delete them. Logging interrupted.');
      return;
    }
    size += JSON.stringify(copy).length;
    const terminal = event.kind === 'match-result';
    const interrupted = event.kind === 'interrupted';
    // Immutable metadata for React; the event array is private and never exposed to exports without cloning.
    log.events.push({ ...copy, seq: log.events.length + 1 });
    update(log.matchId, (item) => ({
      ...item,
      revision: item.revision + 1,
      sent: false,
      coverage: {
        ...item.coverage,
        endMs: event.atMs,
        status: terminal ? 'finished' : interrupted ? 'interrupted' : 'recording',
        complete: terminal && item.coverage.startMs === 0 && !item.coverage.gaps.length,
      },
      result: terminal
        ? {
            status: String(event.data.status),
            winner: typeof event.data.winner === 'string' ? event.data.winner : null,
            reason: typeof event.data.reason === 'string' ? event.data.reason : null,
            atMs: event.atMs,
          }
        : item.result,
    }));
    if (terminal || interrupted) {
      flush();
      publish();
    } else schedule();
  }
  function interrupt() {
    const log = active();
    if (log?.coverage.status === 'recording')
      event({
        atMs: log.coverage.endMs,
        kind: 'interrupted',
        origin: 'recorder',
        factionId: null,
        data: { reason: 'left-match' },
      });
    flush();
  }
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start(
      initial: Record<string, unknown>,
      atMs = 0,
      checkpoint?: LogCheckpoint,
      restored = false,
    ) {
      const existing = checkpoint && snapshot.logs.find((log) => log.matchId === checkpoint.id);
      if (
        existing &&
        existing.events.length === checkpoint.seq &&
        existing.coverage.endMs === atMs &&
        checkpoint.atMs === atMs &&
        version === existing.gameVersion &&
        existing.coverage.status !== 'interrupted'
      ) {
        snapshot.activeId = existing.matchId;
        lastAiDiagnostic.clear();
        for (const event of existing.events)
          if (event.kind === 'ai-decision' && event.data.action)
            lastAiDiagnostic.set(event.factionId, event.atMs);
        publish();
        return;
      }
      interrupt();
      // A stale saved game never silently overwrites a newer event prefix.
      if (existing?.coverage.status === 'recording')
        update(existing.matchId, (log) => ({
          ...log,
          coverage: {
            ...log.coverage,
            status: 'interrupted',
            complete: false,
            gaps: [...log.coverage.gaps, 'saved-game-checkpoint-mismatch'],
          },
        }));
      const id = crypto.randomUUID();
      const log: MatchLog = {
        format: 'dotfield.match',
        schemaVersion: 1,
        matchId: id,
        gameVersion: version,
        startedAt: new Date().toISOString(),
        initial: structuredClone(initial),
        coverage: {
          startMs: atMs,
          endMs: atMs,
          status: 'recording',
          complete: false,
          gaps: atMs > 0 || checkpoint || restored ? ['earlier-events-unavailable'] : [],
        },
        events: [],
        notes: [],
        result: null,
        sent: false,
        revision: 0,
      };
      lastAiDiagnostic.clear();
      snapshot = { ...snapshot, activeId: id, logs: [log, ...snapshot.logs] };
      flush();
      publish();
    },
    event,
    checkpoint(atMs: number): LogCheckpoint | undefined {
      const log = active();
      if (!log) return;
      if (log.coverage.status === 'recording')
        update(log.matchId, (item) => ({
          ...item,
          revision: item.coverage.endMs === atMs ? item.revision : item.revision + 1,
          sent: item.coverage.endMs === atMs ? item.sent : false,
          coverage: { ...item.coverage, endMs: atMs },
        }));
      flush();
      const current = active()!;
      return { id: current.matchId, seq: current.events.length, atMs: current.coverage.endMs };
    },
    note(id: string, text: string, atMs: number | null = null) {
      update(id, (log) => ({
        ...log,
        notes: text ? [{ text: text.slice(0, 4000), atMs }] : [],
        revision: log.revision + 1,
        sent: false,
      }));
      flush();
      publish();
    },
    selection(ids: readonly string[]) {
      return selectForExport(snapshot.logs.filter((log) => ids.includes(log.matchId)));
    },
    markSent(selection: ExportSelection) {
      snapshot.logs = snapshot.logs.map((log) =>
        selection.revisions.some(
          (item) => item.id === log.matchId && item.revision === log.revision,
        )
          ? { ...log, sent: true }
          : log,
      );
      flush();
      publish();
    },
    removeAll() {
      if (snapshot.activeId && active()?.coverage.status === 'recording') return;
      try {
        storage.write([]);
        if (timer !== null) clearTimeout(timer);
        timer = null;
        snapshot = { logs: [], warning: '', activeId: null };
        size = 2;
        readFailed = false;
      } catch {
        snapshot.warning = 'Logs could not be deleted. They are still available here. Try again.';
      }
      publish();
    },
    flush,
    interrupt,
    dispose() {
      flush();
      listeners.clear();
    },
  };
}
export type HistoryStore = ReturnType<typeof createHistoryStore>;
