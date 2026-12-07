import type { GameEvent } from '@/game/events';
import type { ExportSelection, LogCheckpoint, MatchLog } from '@/match-history/domain/match-log';
import { selectForExport } from '@/match-history/domain/match-log';
import { type HistoryStorage, MAX_STORED_CHARACTERS } from '@/match-history/infra/local-history';

import { mergeWaitRationale, waitSignature } from './wait-rationale';

export interface HistorySnapshot {
  logs: readonly MatchLog[];
  warning: string;
  activeId: string | null;
}
export const MAX_HISTORY_CHARACTERS = 15_000_000;
interface WaitSummary {
  count: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  workerLatencyMs: { count: number; totalMs: number; minMs: number; maxMs: number } | null;
}
function metadataSize({ coverage, revision, sent, notes, result }: MatchLog) {
  return JSON.stringify({ coverage, revision, sent, notes, result }).length;
}
function waitSummary(event: GameEvent, previous?: WaitSummary): WaitSummary {
  const latency = event.data.workerLatencyMs;
  let workerLatencyMs = previous?.workerLatencyMs ?? null;
  if (typeof latency === 'number' && Number.isFinite(latency) && latency >= 0)
    workerLatencyMs = {
      count: (workerLatencyMs?.count ?? 0) + 1,
      totalMs: (workerLatencyMs?.totalMs ?? 0) + latency,
      minMs: Math.min(workerLatencyMs?.minMs ?? latency, latency),
      maxMs: Math.max(workerLatencyMs?.maxMs ?? latency, latency),
    };
  const startMs = previous?.startMs ?? event.atMs;
  return {
    count: (previous?.count ?? 0) + 1,
    startMs,
    endMs: event.atMs,
    durationMs: event.atMs - startMs,
    workerLatencyMs,
  };
}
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
  const waits = new Map<
    string | null,
    { index: number; signature: string; summary: WaitSummary }
  >();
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
    snapshot.logs = snapshot.logs.map((log) => {
      if (log.matchId !== id) return log;
      const next = change(log);
      size += metadataSize(next) - metadataSize(log);
      return next;
    });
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
      if (size > MAX_HISTORY_CHARACTERS) {
        failure(
          'Log storage limit reached. Export logs, then delete them to free space. Logging interrupted.',
        );
        return;
      }
      const storedSize = storage.write(snapshot.logs);
      if (size > MAX_HISTORY_CHARACTERS * 0.8 || storedSize > MAX_STORED_CHARACTERS * 0.8) {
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
    // Commands describe successful actions; diagnostics sample actions and summarize waits.
    if (event.kind === 'departure' || event.kind === 'arrival' || event.kind === 'ai-request')
      return;
    if (
      event.kind === 'ai-applied' &&
      (event.data.outcome === 'applied' || event.data.outcome === 'no-command')
    )
      return;
    const log = active();
    if (!log || log.coverage.status !== 'recording') return;
    const isWait = event.kind === 'ai-decision' && !event.data.action;
    if (!isWait)
      if (event.factionId === null || event.origin === 'simulation') waits.clear();
      else waits.delete(event.factionId);
    if (event.kind === 'ai-decision' && event.data.action) {
      const previous = lastAiDiagnostic.get(event.factionId);
      if (previous !== undefined && event.atMs - previous < 30_000) return;
      lastAiDiagnostic.set(event.factionId, event.atMs);
    }
    const copy = structuredClone(event);
    let previous: ReturnType<typeof waits.get>;
    let signature = '';
    let summary: WaitSummary | undefined;
    if (isWait) {
      signature = waitSignature(copy.data);
      previous = waits.get(event.factionId);
      if (
        previous &&
        (previous.signature !== signature ||
          event.atMs < previous.summary.endMs ||
          event.atMs - previous.summary.startMs >= 10_000)
      )
        previous = undefined;
      summary = waitSummary(event, previous?.summary);
    }
    const index = previous?.index ?? log.events.length;
    const record = previous
      ? {
          ...log.events[index],
          data: {
            ...log.events[index].data,
            ...(Object.hasOwn(copy.data, 'rationale')
              ? {
                  rationale: mergeWaitRationale(
                    log.events[index].data.rationale,
                    copy.data.rationale,
                  ),
                }
              : {}),
            wait: summary,
          },
        }
      : { ...copy, seq: index + 1 };
    const eventDelta = previous
      ? JSON.stringify(record).length - JSON.stringify(log.events[index]).length
      : JSON.stringify(record).length + (index > 0 ? 1 : 0);
    const terminal = event.kind === 'match-result';
    const interrupted = event.kind === 'interrupted';
    const next: MatchLog = {
      ...log,
      revision: log.revision + 1,
      sent: false,
      coverage: {
        ...log.coverage,
        endMs: event.atMs,
        status: terminal ? 'finished' : interrupted ? 'interrupted' : 'recording',
        complete: terminal && log.coverage.startMs === 0 && !log.coverage.gaps.length,
      },
      result: terminal
        ? {
            status: String(event.data.status),
            winner: typeof event.data.winner === 'string' ? event.data.winner : null,
            reason: typeof event.data.reason === 'string' ? event.data.reason : null,
            atMs: event.atMs,
          }
        : log.result,
    };
    if (
      size + eventDelta + metadataSize(next) - metadataSize(log) >
      MAX_HISTORY_CHARACTERS - 4096
    ) {
      failure('Log storage limit reached. Export logs, then delete them. Logging interrupted.');
      return;
    }
    size += eventDelta;
    // The private event array is cloned for exports; replace records rather than mutating their data.
    log.events[index] = record;
    update(log.matchId, () => next);
    if (summary) waits.set(event.factionId, { index, signature, summary });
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
      waits.clear();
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
      // A saved prefix must never change without advancing its event-count checkpoint.
      waits.clear();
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
