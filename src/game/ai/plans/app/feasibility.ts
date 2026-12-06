import type { AssemblyPreparation } from '@/game/ai/assembly';
import type { DecisionBudget } from '@/game/ai/budget';
import { forecastBattle } from '@/game/ai/forecast';
import { incomingThreat, keepsHomeReserve, remainingDeliveryMs } from '@/game/ai/mobility';
import { dispatchUnits } from '@/game/dispatch';
import { minimumTravelMultiplier } from '@/game/features/slow-zone';
import { remainingTravelBound } from '@/game/route';
import type { SimulationState } from '@/game/types';

const MAX_REHEARSAL_MS = 60_000;

function deliveries(state: SimulationState): number {
  const multiplier = minimumTravelMultiplier(state);
  return Math.max(
    0,
    ...state.transfers.map((transfer) => remainingTravelBound(transfer, multiplier)),
    ...Object.values(state.aircraft ?? {}).map(remainingDeliveryMs),
  );
}

/** Rehearse normal-cadence consolidation then assault, not simultaneous orders.
 * At most six contributors and sixty simulation seconds, sharing the budget. */
export function feasiblePreparation(
  state: SimulationState,
  preparation: AssemblyPreparation,
  factionId: string,
  budget: DecisionBudget,
  decisionIntervalMs: number,
): boolean | null {
  if (budget.expired()) return null;
  let supplied = state;
  let issued = 0;
  const resources = [...new Set([preparation.order.sourceId, ...preparation.resourceIds])].filter(
    (id) => id !== preparation.stagingId,
  );
  for (const resource of resources) {
    // Already committed deliveries are included in the world forecast, not issued twice.
    if (supplied.transfers.some((t) => t.owner === factionId && t.sourceId === resource)) continue;
    if (issued > 0) {
      if (budget.expired()) return null;
      if (supplied.elapsedMs - state.elapsedMs + decisionIntervalMs >= MAX_REHEARSAL_MS)
        return false;
      supplied = forecastBattle(supplied, decisionIntervalMs);
    }
    if (incomingThreat(supplied, resource, factionId)) return false;
    const before = supplied;
    supplied = dispatchUnits(supplied, resource, preparation.stagingId, factionId);
    if (supplied !== before) issued++;
    if (!keepsHomeReserve(before, supplied, factionId)) return false;
  }
  if (!issued) return false;
  const assemblyWait =
    Math.ceil(Math.max(decisionIntervalMs, deliveries(supplied)) / decisionIntervalMs) *
    decisionIntervalMs;
  const supplyHorizon = supplied.elapsedMs - state.elapsedMs + assemblyWait;
  if (supplyHorizon > MAX_REHEARSAL_MS) return false;
  if (budget.expired()) return null;
  const assembled = forecastBattle(supplied, assemblyWait);
  const assaulted = dispatchUnits(
    assembled,
    preparation.stagingId,
    preparation.objectiveId,
    factionId,
  );
  if (assaulted === assembled || !keepsHomeReserve(assembled, assaulted, factionId)) return false;
  const assaultHorizon = deliveries(assaulted) + 3_000;
  if (supplyHorizon + assaultHorizon > MAX_REHEARSAL_MS) return false;
  if (budget.expired()) return null;
  const held = forecastBattle(assaulted, assaultHorizon);
  if (held.territories.find((city) => city.id === preparation.objectiveId)?.owner !== factionId)
    return false;
  if (budget.expired()) return null;
  const baseline = forecastBattle(state, supplyHorizon + assaultHorizon);
  return (
    keepsHomeReserve(baseline, held, factionId) &&
    preparation.resourceIds.every(
      (resource) =>
        baseline.territories.find((city) => city.id === resource)?.owner !== factionId ||
        held.territories.find((city) => city.id === resource)?.owner === factionId,
    )
  );
}
