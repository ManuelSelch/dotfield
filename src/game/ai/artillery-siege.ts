import { cityType, convertCity } from '@/game/city-conversion';
import { artilleryTarget } from '@/game/features/artillery';
import { CITY_CONVERSION_COST } from '@/game/settings';
import type { SimulationState, TerritoryState } from '@/game/types';

import type { DecisionWindow } from './budget';
import type { AiConfig } from './config';
import { chooseOrder, getBaseline, type BaselineForecasts } from './decision';
import { forecastBattle } from './forecast';
import { keepsHomeReserve } from './mobility';
import type { AiOrder } from './score';

export interface ArtillerySiege {
  readonly siteId: string;
  readonly attack: AiOrder;
}

/** A short, concrete siege must unlock a legal ground capture, not just do damage. */
export function chooseArtillerySiege(
  state: SimulationState,
  config: AiConfig,
  factionId: string,
  sites: readonly TerritoryState[],
  baselines: BaselineForecasts,
  budget: DecisionWindow,
): ArtillerySiege | undefined {
  if (state.territories.some((city) => city.owner === factionId && cityType(city) === 'artillery'))
    return undefined;
  let best: ArtillerySiege | undefined;
  const alreadyCapturable = new Map<string, boolean>();
  for (const site of sites) {
    if (budget.expired()) break;
    if (site.units <= CITY_CONVERSION_COST.artillery) continue;
    const target = artilleryTarget(state, site);
    if (!target || alreadyCapturable.get(target.id)) continue;
    const converted = convertCity(state, site.id, 'artillery', factionId);
    if (converted === state) continue;
    const prepared = forecastBattle(converted, config.decisionIntervalMs);
    const heldSite = prepared.territories.find((city) => city.id === site.id)!;
    const softened = prepared.territories.find((city) => city.id === target.id)!;
    if (
      heldSite.owner !== factionId ||
      softened.owner !== target.owner ||
      !keepsHomeReserve(state, prepared, factionId) ||
      budget.expired()
    )
      continue;
    const withoutGun = getBaseline(baselines, state, config.decisionIntervalMs);
    const originalTarget = withoutGun.territories.find((city) => city.id === target.id)!;
    if (originalTarget.owner !== target.owner || softened.units >= originalTarget.units) continue;
    const attack = chooseOrder(prepared, config, factionId, undefined, undefined, budget, {
      targetId: target.id,
      excludedSourceId: site.id,
    });
    if (attack?.kind !== 'attack' || budget.expired()) continue;
    if (!alreadyCapturable.has(target.id)) {
      const ordinary = chooseOrder(withoutGun, config, factionId, undefined, undefined, budget, {
        targetId: target.id,
      });
      if (budget.expired()) break;
      alreadyCapturable.set(target.id, ordinary?.kind === 'attack');
    }
    if (alreadyCapturable.get(target.id)) continue;
    if (!best || attack.score > best.attack.score) best = { siteId: site.id, attack };
  }
  return best;
}
