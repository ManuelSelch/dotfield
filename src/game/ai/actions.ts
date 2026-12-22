import {
  decidePlans,
  hasPendingPlanDelivery,
  previousFactionPlans,
} from '@/game/ai/plans/app/decision';
import { terminalPlan } from '@/game/ai/plans/domain/types';
import { launchAircraft } from '@/game/aircraft';
import { cityType, convertCity } from '@/game/city-conversion';
import { dispatchUnits } from '@/game/dispatch';
import { artilleryTarget } from '@/game/features/artillery';
import { getTerritoryGrowthRate } from '@/game/features/growth-rate';
import { shieldRechargeSource } from '@/game/features/network-shields';
import { minimumTravelMultiplier } from '@/game/features/slow-zone';
import { remainingTravelBound } from '@/game/route';
import {
  AIR_DELIVERY_INTERVAL_MS,
  BATCH_SIZE,
  CITY_CONVERSION_COST,
  DEFENDER_SHIELD_CAPACITY,
  SIMULATION_STEP_MS,
  WATCHTOWER_RANGE,
} from '@/game/settings';
import type { CityType, FactionId, SimulationState, TerritoryState } from '@/game/types';

import { chooseAirfieldAssault, rehearseAirfield, type AirfieldAssault } from './airfield-assault';
import { chooseArtillerySiege, type ArtillerySiege } from './artillery-siege';
import { chooseAssembly, type AssemblyConstraint, type AssemblyPreparation } from './assembly';
import {
  createBudget,
  type DecisionBudget,
  type DecisionOptions,
  type DecisionWindow,
} from './budget';
import { DEFAULT_AI, type AiConfig } from './config';
import { chooseOrder, getBaseline, type BaselineForecasts } from './decision';
import { newlyDeniedRoutes } from './defender-strategy';
import { forecastBattle } from './forecast';
import { frontlineDistances } from './logistics';
import {
  groundLegal,
  incomingThreat,
  keepsHomeReserve,
  remainingDeliveryMs,
  safeAirDeparture,
} from './mobility';
import { evaluateOrder, type AiOrder } from './score';
import { AiDecisionTraceCollector } from './trace';

// AiOrder.kind remains the tactical reason, never a command discriminator.
export type AiAction =
  | (AiOrder & { readonly type: 'ground' | 'airlift' })
  | {
      readonly type: 'convert';
      readonly cityId: string;
      readonly cityType: CityType;
      readonly score: number;
    };

/** Revalidate stale worker decisions through the exact public player commands. */
export function applyAiAction(
  state: SimulationState,
  action: AiAction,
  factionId: FactionId,
): SimulationState {
  switch (action.type) {
    case 'ground':
      return dispatchUnits(state, action.sourceId, action.targetId, factionId);
    case 'airlift':
      return launchAircraft(state, action.sourceId, action.targetId, factionId);
    case 'convert':
      return convertCity(state, action.cityId, action.cityType, factionId);
  }
}

function knownHorizon(state: SimulationState): number {
  const multiplier = minimumTravelMultiplier(state);
  return Math.max(
    0,
    ...state.transfers.map((t) => remainingTravelBound(t, multiplier)),
    ...Object.values(state.aircraft ?? {}).map(remainingDeliveryMs),
  );
}
function grid(ms: number): number {
  return Math.ceil(ms / SIMULATION_STEP_MS) * SIMULATION_STEP_MS;
}

function chooseFlight(
  state: SimulationState,
  config: AiConfig,
  factionId: string,
  trace?: AiDecisionTraceCollector,
  baselines: BaselineForecasts = new Map(),
  budget?: DecisionBudget,
  airfield?: { siteId: string; targetId?: string; hostileOnly?: boolean },
): AiAction | null {
  const distances = frontlineDistances(state, factionId);
  let best: AiAction | null = null;
  let bestIndex = Infinity;
  const main = state.aiPlans?.[factionId]?.main;
  const landing =
    main?.kind === 'airfield-assault' && !terminalPlan(main) ? main.objectiveId : null;
  const targetPriority = (target: SimulationState['territories'][number]) =>
    target.owner === factionId && incomingThreat(state, target.id, factionId)
      ? 0
      : target.id === state.relay?.cityId && target.owner !== factionId
        ? 1
        : target.id === landing
          ? 2
          : target.owner !== factionId
            ? 3
            : 4;
  const targets = [...state.territories].sort((a, b) => targetPriority(a) - targetPriority(b));
  for (const source of state.territories) {
    if (budget?.expired()) break;
    if (source.owner !== factionId || (airfield && source.id !== airfield.siteId)) continue;
    const planeState = state.aircraft?.[source.id];
    if (!planeState) continue;
    if (planeState.phase !== 'ready') {
      trace?.block('aircraft-not-ready', 'airlift', { cityId: source.id });
      continue;
    }
    if (source.units <= 1) {
      trace?.block('insufficient-garrison', 'airlift', { cityId: source.id });
      continue;
    }
    if (state.transfers.some((t) => t.sourceId === source.id && t.owner === factionId)) {
      trace?.block('source-has-order', 'airlift', { cityId: source.id });
      continue;
    }
    for (const target of targets) {
      if (budget?.expired()) break;
      if (target.id === source.id) continue;
      if (
        airfield &&
        ((airfield.targetId && target.id !== airfield.targetId) ||
          target.owner === factionId ||
          (airfield.hostileOnly && target.owner === 'neutral') ||
          groundLegal(state, source, target))
      )
        continue;
      const launched = launchAircraft(state, source.id, target.id, factionId);
      if (launched === state) {
        trace?.block('no-target', 'airlift', { sourceId: source.id, targetId: target.id });
        continue;
      }
      if (!keepsHomeReserve(state, launched, factionId)) {
        trace?.block('home-reserve', 'airlift', { sourceId: source.id, targetId: target.id });
        continue;
      }
      if (!safeAirDeparture(state, launched, source.id, factionId)) {
        trace?.block('unsafe-airlift', 'airlift', { sourceId: source.id, targetId: target.id });
        continue;
      }
      const plane = launched.aircraft![source.id];
      const horizon = grid(
        Math.max(
          plane.durationMs + Math.ceil(plane.cargo / BATCH_SIZE) * AIR_DELIVERY_INTERVAL_MS,
          knownHorizon(state),
        ),
      );
      const baseline = getBaseline(baselines, state, horizon);
      if (budget?.expired()) break;
      const proposed = forecastBattle(launched, horizon);
      // Even if the target would fall eventually, losing the home destroys the
      // remaining cargo. Never score a flight as a ground army that survives it.
      if (
        proposed.territories.find((c) => c.id === source.id)?.owner !== factionId ||
        !keepsHomeReserve(baseline, proposed, factionId)
      ) {
        trace?.block('home-reserve', 'airlift', { sourceId: source.id, targetId: target.id });
        continue;
      }
      const evaluation = evaluateOrder(
        state,
        source,
        target,
        baseline,
        proposed,
        horizon,
        config,
        factionId,
        distances,
        0,
        plane.cargo,
      );
      if (!evaluation.order) {
        if (evaluation.rejection)
          trace?.block(evaluation.rejection, 'airlift', {
            sourceId: source.id,
            targetId: target.id,
          });
        continue;
      }
      const order = { ...evaluation.order, type: 'airlift' as const };
      trace?.consider(order, order.score);
      const index =
        state.territories.indexOf(source) * state.territories.length +
        state.territories.indexOf(target);
      if (!best || order.score > best.score || (order.score === best.score && index < bestIndex)) {
        best = order;
        bestIndex = index;
      }
    }
  }
  return best;
}

function forecastAssaultFlight(
  state: SimulationState,
  config: AiConfig,
  factionId: string,
  budget: DecisionBudget,
  siteId: string,
  targetId?: string,
  hostileOnly?: boolean,
): AiOrder | null {
  const flight = chooseFlight(state, config, factionId, undefined, undefined, budget, {
    siteId,
    targetId,
    hostileOnly,
  });
  return flight?.type === 'airlift' ? flight : null;
}

function distanceToTransfer(
  city: { x: number; y: number },
  transfer: SimulationState['transfers'][number],
): number {
  const dx = transfer.to.x - transfer.from.x,
    dy = transfer.to.y - transfer.from.y;
  const length2 = dx * dx + dy * dy;
  const progress = length2
    ? Math.max(
        0,
        Math.min(1, ((city.x - transfer.from.x) * dx + (city.y - transfer.from.y) * dy) / length2),
      )
    : 0;
  return Math.hypot(
    city.x - (transfer.from.x + progress * dx),
    city.y - (transfer.from.y + progress * dy),
  );
}

function canSpareProducer(owned: readonly TerritoryState[], producers: readonly TerritoryState[]) {
  return producers.length >= 3 && owned.length - producers.length < Math.floor(owned.length / 3);
}

function conversionSiteBlock(state: SimulationState, city: TerritoryState, factionId: string) {
  if (city.id === state.homeCityIds?.[factionId]) return 'city-is-home';
  if (incomingThreat(state, city.id, factionId)) return 'city-threatened';
  if (state.transfers.some((t) => t.sourceId === city.id || t.targetId === city.id))
    return 'city-has-pending-order';
  return null;
}

function chooseConversion(
  state: SimulationState,
  config: AiConfig,
  factionId: string,
  trace?: AiDecisionTraceCollector,
  conversionPenalty = 0,
  baselines: BaselineForecasts = new Map(),
  optionalRoles = true,
  budget?: DecisionWindow,
  counterArtilleryTargets?: ReadonlySet<string>,
): AiAction | null {
  const owned = state.territories.filter((c) => c.owner === factionId);
  const producers = owned.filter((c) => cityType(c) === 'production');
  // Keep at least two producers and at least two thirds of the economy intact.
  // Only assign roles to Production, never switch an assigned role back/forth.
  if (!canSpareProducer(owned, producers)) {
    trace?.block('conversion-economy-guard', 'decision');
    return null;
  }
  // Ordinary role builds wait for offense. Counterbattery evaluates artillery
  // only, retaining the same cost, economy, source-safety and role-limit checks.
  if (!optionalRoles && !counterArtilleryTargets) trace?.block('offense-available', 'conversion');
  const reserved = new Set(
    counterArtilleryTargets
      ? Object.values(previousFactionPlans(state, factionId)).flatMap((plan) =>
          plan && !terminalPlan(plan)
            ? [...plan.resourceIds, plan.stagingId, plan.objectiveId]
            : [],
        )
      : [],
  );
  let best: AiAction | null = null;
  const hasWatchtower = owned.some((city) => cityType(city) === 'watchtower');
  const hasArtillery = owned.some((city) => cityType(city) === 'artillery');
  const artilleryRole = owned.find((city) => cityType(city) === 'artillery');
  if (artilleryRole) trace?.block('role-already-built', 'conversion', { cityId: artilleryRole.id });
  const watchtowerRole = owned.find((city) => cityType(city) === 'watchtower');
  if (watchtowerRole)
    trace?.block('role-already-built', 'conversion', { cityId: watchtowerRole.id });
  for (const city of producers) {
    if (budget?.expired()) break;
    if (reserved.has(city.id)) continue;
    const blocked = conversionSiteBlock(state, city, factionId);
    if (blocked) {
      trace?.block(blocked, 'conversion', { cityId: city.id });
      continue;
    }
    const economicCost = getTerritoryGrowthRate(state, city) * 5;
    if (optionalRoles || counterArtilleryTargets) {
      const hasArtilleryRole = hasArtillery;
      const canArtilleryHit = artilleryTarget(state, { ...city, cityType: 'artillery' });
      if (
        !hasArtilleryRole &&
        city.units > CITY_CONVERSION_COST.artillery &&
        canArtilleryHit &&
        (!counterArtilleryTargets || counterArtilleryTargets.has(canArtilleryHit.id))
      ) {
        const converted = convertCity(state, city.id, 'artillery', factionId);
        if (converted !== state) {
          const horizon = grid(Math.max(10_000, knownHorizon(state)));
          if (budget?.expired()) break;
          const baseline = getBaseline(baselines, state, horizon);
          if (budget?.expired()) break;
          const proposed = forecastBattle(converted, horizon);
          const damage = baseline.territories.reduce((sum, target) => {
            if (target.owner === factionId || target.owner === 'neutral') return sum;
            const after = proposed.territories.find((city) => city.id === target.id)!;
            return sum + Math.max(0, target.units - after.units);
          }, 0);
          const score = config.attackScore + Math.min(30, damage * 2) - economicCost;
          if (proposed.territories.find((c) => c.id === city.id)?.owner !== factionId)
            trace?.block('conversion-forecast-fails', 'conversion', { cityId: city.id });
          else if (!keepsHomeReserve(state, proposed, factionId))
            trace?.block('home-reserve', 'conversion', { cityId: city.id });
          else if (
            score <= 0 ||
            (counterArtilleryTargets &&
              !baseline.territories.some(
                (target) =>
                  counterArtilleryTargets.has(target.id) &&
                  proposed.territories.find((city) => city.id === target.id)!.units < target.units,
              ))
          )
            trace?.block('artillery-not-useful', 'conversion', { cityId: city.id });
          else {
            const action: AiAction = {
              type: 'convert',
              cityId: city.id,
              cityType: 'artillery',
              score,
            };
            trace?.consider(action, score - conversionPenalty);
            if (!best || score > best.score) best = action;
          }
        }
      } else if (!hasArtilleryRole && !canArtilleryHit)
        trace?.block('artillery-not-useful', 'conversion', { cityId: city.id });
      else if (!hasArtilleryRole)
        trace?.block('below-conversion-cost', 'conversion', { cityId: city.id });
      if (counterArtilleryTargets) continue;
      const canBuildWatchtower = !hasWatchtower && city.units > CITY_CONVERSION_COST.watchtower;
      if (canBuildWatchtower) {
        const threats = state.transfers.filter(
          (transfer) =>
            transfer.owner !== factionId && distanceToTransfer(city, transfer) <= WATCHTOWER_RANGE,
        );
        if (threats.length) {
          const converted = convertCity(state, city.id, 'watchtower', factionId);
          const horizon = grid(Math.max(5_000, Math.min(10_000, knownHorizon(state))));
          if (budget?.expired()) break;
          const baseline = getBaseline(baselines, state, horizon);
          if (budget?.expired()) break;
          const proposed = forecastBattle(converted, horizon);
          const before = baseline.transfers
            .filter((transfer) => transfer.owner !== factionId)
            .reduce((sum, transfer) => sum + transfer.units, 0);
          const after = proposed.transfers
            .filter((transfer) => transfer.owner !== factionId)
            .reduce((sum, transfer) => sum + transfer.units, 0);
          const protectedUnits = Math.max(0, before - after);
          const score = config.defenceScore + Math.min(40, protectedUnits * 2) - economicCost;
          if (proposed.territories.find((c) => c.id === city.id)?.owner !== factionId)
            trace?.block('conversion-forecast-fails', 'conversion', { cityId: city.id });
          else if (!keepsHomeReserve(state, proposed, factionId))
            trace?.block('home-reserve', 'conversion', { cityId: city.id });
          else if (converted === state || protectedUnits <= 0 || score <= 0)
            trace?.block('watchtower-not-useful', 'conversion', { cityId: city.id });
          else {
            const action: AiAction = {
              type: 'convert',
              cityId: city.id,
              cityType: 'watchtower',
              score,
            };
            trace?.consider(action, score - conversionPenalty);
            if (!best || score > best.score) best = action;
          }
        } else trace?.block('watchtower-not-useful', 'conversion', { cityId: city.id });
      } else if (!hasWatchtower)
        trace?.block('below-conversion-cost', 'conversion', { cityId: city.id });
    }
    const converted = convertCity(state, city.id, 'defender', factionId);
    if (converted === state || converted.territories.find((c) => c.id === city.id)!.units < 20) {
      trace?.block('below-conversion-cost', 'conversion', { cityId: city.id });
      continue;
    }
    const denied = newlyDeniedRoutes(state, converted, factionId);
    // Extra Defenders must add real transit denial; do not buy redundant shields.
    if (
      !denied &&
      (owned.some((c) => cityType(c) === 'defender') ||
        shieldRechargeSource(state, city.id).capacity >= DEFENDER_SHIELD_CAPACITY)
    ) {
      trace?.block('defender-not-useful', 'conversion', { cityId: city.id });
      continue;
    }
    // A held, exposed front facing an army it cannot cheaply attack. Shield
    // recharge is long-term denial, never a fictional immediate free shield.
    const exposed = state.territories.some(
      (hostile) =>
        hostile.owner !== factionId &&
        hostile.owner !== 'neutral' &&
        hostile.units > city.units &&
        groundLegal(state, hostile, city) &&
        Math.hypot(hostile.x - city.x, hostile.y - city.y) <= 180,
    );
    if (!exposed) {
      trace?.block('defender-not-useful', 'conversion', { cityId: city.id });
      continue;
    }
    const horizon = grid(Math.max(30_000, knownHorizon(state)));
    if (budget?.expired()) break;
    const proposed = forecastBattle(converted, horizon);
    if (proposed.territories.find((c) => c.id === city.id)?.owner !== factionId) {
      trace?.block('conversion-forecast-fails', 'conversion', { cityId: city.id });
      continue;
    }
    if (!keepsHomeReserve(state, proposed, factionId)) {
      trace?.block('home-reserve', 'conversion', { cityId: city.id });
      continue;
    }
    const score = config.frontlineScore + 5 + Math.min(12, denied * 4) - economicCost;
    if (score > 0) {
      const action: AiAction = { type: 'convert', cityId: city.id, cityType: 'defender', score };
      trace?.consider(action, score - conversionPenalty);
      if (!best || score > best.score) best = action;
    } else trace?.block('non-positive-score', 'conversion', { cityId: city.id });
  }
  return best;
}

/** One deterministic command per decision; legacy chooseOrder remains ground-only. */
function selectAction(
  state: SimulationState,
  config: AiConfig,
  factionId: FactionId,
  trace?: AiDecisionTraceCollector,
  options?: DecisionOptions,
  sharedBudget?: DecisionWindow,
  assemblyConstraint?: AssemblyConstraint,
  onPreparation?: (preparation: AssemblyPreparation) => void,
): {
  action: AiAction | null;
  priority: number;
  priorityOverride: boolean;
  counterArtillery?: boolean;
  siege?: ArtillerySiege;
  airfield?: AirfieldAssault;
} {
  if (
    state.roundStatus !== 'playing' ||
    !state.rules.factions[factionId] ||
    factionId === 'neutral'
  ) {
    trace?.block('round-not-playing', 'decision');
    return { action: null, priority: Number.NEGATIVE_INFINITY, priorityOverride: false } as const;
  }
  const budget = sharedBudget ?? createBudget(options);
  const bombardingGuns = new Set(
    state.territories
      .filter(
        (city) =>
          city.owner !== factionId &&
          cityType(city) === 'artillery' &&
          artilleryTarget(state, city)?.owner === factionId,
      )
      .map((city) => city.id),
  );
  const plans = previousFactionPlans(state, factionId);
  const mayStartOperation = !Object.values(plans).some((plan) => plan && !terminalPlan(plan));
  const activeAirfield = plans.main?.kind === 'airfield-assault' && !terminalPlan(plans.main);
  // Retain evaluated alternatives for operation policies even through the pure API.
  if ((bombardingGuns.size || mayStartOperation || activeAirfield) && !trace)
    trace = new AiDecisionTraceCollector();
  const baselines: BaselineForecasts = new Map();
  const direct = chooseOrder(state, config, factionId, trace, baselines, budget.portion(0.5));
  const assembly = budget.expired()
    ? null
    : chooseAssembly(
        state,
        config,
        factionId,
        trace,
        budget.portion(1 / 3),
        assemblyConstraint,
        onPreparation,
      );
  // A feasible direct attack/expansion is never delayed by assembly; assembly can
  // still replace a lower-value economic reinforcement.
  const offense = direct?.kind === 'attack' || direct?.kind === 'expand';
  const emergency =
    !!direct &&
    (incomingThreat(state, direct.sourceId, factionId) ||
      (direct.kind === 'reinforce' && incomingThreat(state, direct.targetId, factionId)));
  const ground =
    offense || emergency || !assembly
      ? direct
      : assembly.score > (direct?.score ?? Number.NEGATIVE_INFINITY)
        ? assembly
        : direct;
  const offenseAvailable = offense || (assembly !== null && ground === assembly);
  // Stop an active hostile holding clock before optional purchases or side
  // objectives. Ground recapture plans already pass real forecasts/home safety.
  if (
    ground?.kind === 'attack' &&
    state.relay &&
    state.elapsedMs >= state.relay.activateAtMs &&
    ground.targetId === state.relay.cityId
  )
    return {
      action: { ...ground, type: 'ground' as const },
      priority: ground.score,
      priorityOverride: true,
    };

  // Known emergency rescue/interception takes priority over construction.
  if (
    ground &&
    (incomingThreat(state, ground.sourceId, factionId) ||
      (ground.kind === 'reinforce' && incomingThreat(state, ground.targetId, factionId)))
  )
    return {
      action: { ...ground, type: 'ground' as const },
      priority: ground.score,
      priorityOverride: true,
    };

  let best: AiAction | null = ground ? { ...ground, type: 'ground' } : null;
  let bestPriority = ground?.score ?? Number.NEGATIVE_INFINITY;
  const flight = budget.expired()
    ? null
    : chooseFlight(state, config, factionId, trace, baselines, budget.portion(0.5));
  if (flight && (!best || flight.score > bestPriority)) {
    best = flight;
    bestPriority = flight.score;
  }
  // Existing saved aggressive profiles predate roleConversionPenalty. Infer the
  // same modest bias from their stable attackScore so loaded rounds get the fix.
  const conversionPenalty =
    config.roleConversionPenalty ??
    Math.max(0, (config.attackScore - DEFAULT_AI.attackScore) * 0.9);
  const cityIndex = new Map(state.territories.map((city, index) => [city.id, index]));
  const orderIndex = (action: Exclude<AiAction, { type: 'convert' }>) =>
    (action.type === 'airlift' ? state.territories.length ** 2 : 0) +
    cityIndex.get(action.sourceId)! * state.territories.length +
    cityIndex.get(action.targetId)!;
  const evaluatedOrders = trace
    ?.evaluatedActions()
    .filter((action): action is Exclude<AiAction, { type: 'convert' }> => action.type !== 'convert')
    .sort((a, b) => b.score - a.score || orderIndex(a) - orderIndex(b));
  // Construction and the planned landing must not hide an evaluated airborne
  // rescue or active Relay recapture, even when another flight scores higher.
  const urgentFlight =
    bombardingGuns.size || mayStartOperation || activeAirfield
      ? evaluatedOrders?.find(
          (action) =>
            action.type === 'airlift' &&
            (incomingThreat(state, action.sourceId, factionId) ||
              (action.kind === 'reinforce' && incomingThreat(state, action.targetId, factionId)) ||
              (action.kind === 'attack' &&
                state.relay &&
                state.elapsedMs >= state.relay.activateAtMs &&
                action.targetId === state.relay.cityId)),
        )
      : undefined;
  if (urgentFlight && (bombardingGuns.size || activeAirfield))
    return { action: urgentFlight, priority: urgentFlight.score, priorityOverride: true };
  const gunCapture = evaluatedOrders?.find(
    (action) => action.kind === 'attack' && bombardingGuns.has(action.targetId),
  );
  if (gunCapture)
    return { action: gunCapture, priority: gunCapture.score, priorityOverride: false };
  const counterArtillery =
    !budget.expired() && bombardingGuns.size
      ? chooseConversion(
          state,
          config,
          factionId,
          trace,
          conversionPenalty,
          baselines,
          false,
          budget,
          bombardingGuns,
        )
      : null;
  if (counterArtillery)
    return {
      action: counterArtillery,
      priority: counterArtillery.score - conversionPenalty,
      priorityOverride: false,
      counterArtillery: true,
    };
  const offensiveOrder = evaluatedOrders?.find((action) => action.kind !== 'reinforce');
  if (
    mayStartOperation &&
    !urgentFlight &&
    offensiveOrder?.kind !== 'attack' &&
    !budget.expired()
  ) {
    const owned = state.territories.filter((city) => city.owner === factionId);
    const producers = owned.filter((city) => cityType(city) === 'production');
    const sites = canSpareProducer(owned, producers)
      ? producers.filter((city) => !conversionSiteBlock(state, city, factionId))
      : [];
    const siege =
      offensiveOrder?.kind === 'expand' && sites.length
        ? chooseArtillerySiege(state, config, factionId, sites, baselines, budget.portion(0.5))
        : undefined;
    if (siege) {
      const action = {
        type: 'convert',
        cityType: 'artillery',
        cityId: siege.siteId,
        score: siege.attack.score,
      } as const;
      trace?.consider(action);
      return { action, priority: action.score, priorityOverride: false, siege };
    }
    if (sites.length && !owned.some((city) => cityType(city) === 'airfield') && !budget.expired()) {
      const window = budget.portion(0.65);
      const airfield = chooseAirfieldAssault(
        state,
        sites,
        factionId,
        config,
        window,
        (prepared, siteId, targetId) =>
          forecastAssaultFlight(
            prepared,
            config,
            factionId,
            window,
            siteId,
            targetId,
            offensiveOrder?.kind === 'expand',
          ),
      );
      if (airfield) {
        const action = {
          type: 'convert',
          cityType: 'airfield',
          cityId: airfield.siteId,
          score: airfield.score,
        } as const;
        trace?.consider(action);
        return { action, priority: action.score, priorityOverride: false, airfield };
      }
      if (!window.expired()) trace?.block('airfield-not-useful', 'conversion');
    }
  }
  const conversion = budget.expired()
    ? null
    : chooseConversion(
        state,
        config,
        factionId,
        trace,
        conversionPenalty,
        baselines,
        !offenseAvailable,
        budget,
      );
  const conversionPriority = conversion
    ? conversion.score - conversionPenalty
    : Number.NEGATIVE_INFINITY;
  if (conversion && (!best || conversionPriority > bestPriority)) {
    best = conversion;
    bestPriority = conversionPriority;
  }
  return { action: best, priority: bestPriority, priorityOverride: false } as const;
}

export function chooseAction(
  state: SimulationState,
  config: AiConfig = DEFAULT_AI,
  factionId: FactionId = 'enemy',
): AiAction | null {
  return selectAction(state, config, factionId).action;
}

export function chooseActionWithTrace(
  state: SimulationState,
  config: AiConfig = DEFAULT_AI,
  factionId: FactionId = 'enemy',
  options?: DecisionOptions,
) {
  const trace = new AiDecisionTraceCollector();
  const budget = createBudget(options);
  const result = selectAction(state, config, factionId, trace, options, budget);
  if (budget.expired() || budget.truncated()) trace.block('decision-budget', 'decision');
  return {
    action: result.action,
    trace: trace.finish(result.action, {
      selectedPriority: result.priority,
      priorityOverride: result.priorityOverride,
    }),
  };
}

/** Persistent production policy; tactical public APIs above remain stateless. */
export function choosePlannedActionWithTrace(
  state: SimulationState,
  config: AiConfig = DEFAULT_AI,
  factionId: FactionId = 'enemy',
  options?: DecisionOptions,
) {
  const budget = createBudget(options);
  const trace = new AiDecisionTraceCollector();
  const previous = previousFactionPlans(state, factionId);
  const main = previous.main && !terminalPlan(previous.main) ? previous.main : undefined;
  // A spent attack may recruit a new bounded rear army for the same objective.
  // Existing deliveries finish first; active counterattack resources stay reserved.
  const counter = previous.counterattack;
  const counterResources = new Set(
    counter && !terminalPlan(counter)
      ? [...counter.resourceIds, counter.stagingId, counter.objectiveId]
      : [],
  );
  const assemblyConstraint =
    main?.phase === 'execute' && !hasPendingPlanDelivery(state, main, factionId)
      ? {
          ...main,
          resourceIds: state.territories
            .filter((city) => city.owner === factionId && !counterResources.has(city.id))
            .map((city) => city.id),
        }
      : main;
  let preparation: AssemblyPreparation | undefined;
  const tactical = selectAction(
    state,
    config,
    factionId,
    trace,
    options,
    budget.portion(0.65),
    assemblyConstraint,
    (proposal) => {
      preparation = proposal;
      trace.consider({ ...proposal.order, type: 'ground' });
    },
  );
  const result = decidePlans(
    state,
    factionId,
    tactical.action,
    tactical.priorityOverride,
    trace.evaluatedActions(),
    preparation,
    budget,
    config.decisionIntervalMs,
    !budget.truncated(),
    tactical.counterArtillery === true,
    tactical.siege?.attack,
    {
      proposal: tactical.airfield,
      supply: (plan, donorId) => {
        const window = budget.portion(0.75);
        const result = rehearseAirfield(
          state,
          plan.stagingId,
          factionId,
          config,
          window,
          (prepared, siteId, targetId) =>
            forecastAssaultFlight(prepared, config, factionId, window, siteId, targetId),
          donorId,
          plan.objectiveId,
        );
        if (window.expired()) return undefined;
        if (result?.supply) trace.consider({ ...result.supply, type: 'ground' });
        return result?.supply ?? null;
      },
    },
  );
  if (budget.expired() || budget.truncated()) trace.block('decision-budget', 'decision');
  return {
    ...result,
    trace: trace.finish(result.action, {
      selectedPriority:
        result.action === tactical.action ? tactical.priority : result.action?.score,
      priorityOverride: tactical.priorityOverride || result.action !== tactical.action,
    }),
  };
}
