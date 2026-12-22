import { convertCity } from '@/game/city-conversion';
import { dispatchUnits } from '@/game/dispatch';
import { getTerritoryGrowthRate } from '@/game/features/growth-rate';
import { minimumTravelMultiplier } from '@/game/features/slow-zone';
import { availableUnits } from '@/game/launch';
import { remainingTravelBound } from '@/game/route';
import type { SimulationState, TerritoryState } from '@/game/types';

import type { DecisionBudget } from './budget';
import type { AiConfig } from './config';
import { forecastBattle } from './forecast';
import {
  airSupplyRoom,
  groundLegal,
  hasBarrierOpportunity,
  incomingThreat,
  keepsHomeReserve,
} from './mobility';
import type { AiOrder } from './score';

const MAX_PREPARATION_MS = 40_000;

export interface AirfieldAssault {
  readonly siteId: string;
  readonly targetId: string;
  readonly donorId?: string;
  readonly score: number;
}

type ForecastFlight = (state: SimulationState, siteId: string, targetId?: string) => AiOrder | null;

/** Rehearse one real donor order and the actual preparation clock before evaluating the flight. */
export function rehearseAirfield(
  state: SimulationState,
  siteId: string,
  factionId: string,
  config: AiConfig,
  budget: DecisionBudget,
  forecastFlight: ForecastFlight,
  donorId?: string,
  targetId?: string,
): { flight: AiOrder; supply: AiOrder | null } | null {
  const site = state.territories.find((city) => city.id === siteId);
  const plane = state.aircraft?.[siteId];
  if (
    budget.expired() ||
    site?.owner !== factionId ||
    !plane ||
    (plane.phase !== 'preparing' && plane.phase !== 'ready') ||
    incomingThreat(state, siteId, factionId)
  )
    return null;
  let supplied = state;
  if (donorId) {
    const donor = state.territories.find((city) => city.id === donorId);
    const units = availableUnits(state, donorId) - 1;
    if (
      donor?.owner !== factionId ||
      donor.cityType !== 'production' ||
      units < config.minDispatchUnits ||
      units > airSupplyRoom(state, site, factionId) ||
      incomingThreat(state, donorId, factionId) ||
      state.transfers.some((transfer) => transfer.sourceId === donorId) ||
      !groundLegal(state, donor, site)
    )
      return null;
    supplied = dispatchUnits(state, donorId, siteId, factionId);
    if (supplied === state || !keepsHomeReserve(state, supplied, factionId)) return null;
  }
  const multiplier = minimumTravelMultiplier(supplied);
  const wait =
    Math.ceil(
      Math.max(
        plane.phase === 'preparing' ? plane.durationMs - plane.elapsedMs : 0,
        ...supplied.transfers
          .filter((transfer) => transfer.owner === factionId && transfer.targetId === siteId)
          .map((transfer) => remainingTravelBound(transfer, multiplier)),
      ) / config.decisionIntervalMs,
    ) * config.decisionIntervalMs;
  if (wait > MAX_PREPARATION_MS || budget.expired()) return null;
  const prepared = forecastBattle(supplied, wait);
  if (
    !keepsHomeReserve(state, prepared, factionId) ||
    (donorId && prepared.territories.find((city) => city.id === donorId)?.owner !== factionId) ||
    budget.expired()
  )
    return null;
  const flight = forecastFlight(prepared, siteId, targetId);
  if (!flight || flight.kind === 'reinforce' || budget.expired()) return null;
  return {
    flight,
    supply: donorId
      ? { sourceId: donorId, targetId: siteId, kind: 'reinforce', score: flight.score }
      : null,
  };
}

export function chooseAirfieldAssault(
  state: SimulationState,
  sites: readonly TerritoryState[],
  factionId: string,
  config: AiConfig,
  budget: DecisionBudget,
  forecastFlight: ForecastFlight,
): AirfieldAssault | undefined {
  let best: AirfieldAssault | undefined;
  for (const site of sites) {
    if (budget.expired()) break;
    if (!hasBarrierOpportunity(state, site, factionId)) continue;
    const converted = convertCity(state, site.id, 'airfield', factionId);
    if (converted === state || budget.expired()) continue;
    const rehearse = (state: SimulationState, donorId?: string) => {
      const result = rehearseAirfield(
        state,
        site.id,
        factionId,
        config,
        budget,
        forecastFlight,
        donorId,
      );
      if (!result) return false;
      const score =
        result.flight.score * 0.7 - getTerritoryGrowthRate(state, site) * 5 - (donorId ? 5 : 0);
      if (score <= 0) return false;
      if (!best || score > best.score)
        best = { siteId: site.id, targetId: result.flight.targetId, donorId, score };
      return true;
    };
    if (rehearse(converted) || budget.expired()) continue;
    // The donor command happens on a later AI decision, not on the conversion tick.
    const nextDecision = forecastBattle(converted, config.decisionIntervalMs);
    const donors = nextDecision.territories
      .filter(
        (city) =>
          city.id !== site.id && city.owner === factionId && city.units > config.minDispatchUnits,
      )
      .sort((a, b) => b.units - a.units);
    for (const donor of donors) if (budget.expired() || rehearse(nextDecision, donor.id)) break;
  }
  return best;
}
