import type { GameEvent } from '@/game/events';

export interface LogCheckpoint {
  id: string;
  seq: number;
  atMs: number;
}
export interface MatchLog {
  format: 'dotfield.match';
  schemaVersion: 1;
  matchId: string;
  gameVersion: string;
  startedAt: string;
  initial: Record<string, unknown>;
  coverage: {
    startMs: number;
    endMs: number;
    status: 'recording' | 'finished' | 'interrupted';
    complete: boolean;
    gaps: string[];
  };
  events: (GameEvent & { seq: number })[];
  notes: { text: string; atMs: number | null }[];
  result: { status: string; winner: string | null; reason: string | null; atMs: number } | null;
  sent: boolean;
  revision: number;
}
export interface ExportSelection {
  matches: MatchLog[];
  revisions: { id: string; revision: number }[];
}
export function selectForExport(matches: readonly MatchLog[]): ExportSelection {
  const snapshot = structuredClone(matches) as MatchLog[];
  return {
    matches: snapshot,
    revisions: snapshot.map((log) => ({ id: log.matchId, revision: log.revision })),
  };
}
export function batchFile(selection: ExportSelection, exportedAt = new Date().toISOString()) {
  return {
    format: 'dotfield.matches',
    schemaVersion: 1,
    exportedAt,
    matches: selection.matches.map(({ sent: _sent, revision: _revision, ...log }) => ({
      ...log,
      exportedAt,
    })),
  };
}
