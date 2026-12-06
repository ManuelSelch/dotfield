interface Blocker {
  reason: string;
  scope?: string;
  count: number;
}
interface Rationale extends Record<string, unknown> {
  viableCount: number;
  blockedCount: number;
  blockers: Blocker[];
}
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
function rationale(value: unknown): value is Rationale {
  return (
    record(value) &&
    count(value.viableCount) &&
    count(value.blockedCount) &&
    Array.isArray(value.blockers) &&
    value.blockers.every(
      (blocker: unknown) =>
        record(blocker) &&
        typeof blocker.reason === 'string' &&
        count(blocker.count) &&
        (blocker.scope === undefined || typeof blocker.scope === 'string') &&
        Object.keys(blocker).every((key) => ['reason', 'scope', 'count'].includes(key)),
    )
  );
}

/** Counts/reasons vary every evaluation; retain their totals, not one event each.
 * Unknown diagnostic fields remain part of the interval signature. */
export function waitSignature(data: Record<string, unknown>): string {
  const {
    decisionId: _decisionId,
    evaluatedAtMs: _evaluatedAtMs,
    returnedAtMs: _returnedAtMs,
    workerLatencyMs: _workerLatencyMs,
    ...meaning
  } = data;
  let recognized = false;
  if (rationale(meaning.rationale)) {
    recognized = true;
    const {
      viableCount: _viableCount,
      blockedCount: _blockedCount,
      blockers: _blockers,
      ...extra
    } = meaning.rationale;
    meaning.rationale = extra;
  }
  return JSON.stringify([recognized, meaning]);
}

export function mergeWaitRationale(previous: unknown, current: unknown): unknown {
  if (!rationale(previous) || !rationale(current)) return previous;
  const blockers = new Map<string, Blocker>();
  for (const blocker of [...previous.blockers, ...current.blockers]) {
    const key = JSON.stringify([blocker.reason, blocker.scope]);
    const existing = blockers.get(key);
    blockers.set(key, { ...blocker, count: (existing?.count ?? 0) + blocker.count });
  }
  return {
    ...previous,
    viableCount: previous.viableCount + current.viableCount,
    blockedCount: previous.blockedCount + current.blockedCount,
    blockers: [...blockers.values()],
  };
}
