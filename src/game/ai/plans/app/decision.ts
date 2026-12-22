import type { AiAction } from '@/game/ai/actions';
import type { AirfieldAssault } from '@/game/ai/airfield-assault';
import type { AssemblyPreparation } from '@/game/ai/assembly';
import type { DecisionBudget } from '@/game/ai/budget';
import { incomingThreat } from '@/game/ai/mobility';
import { feasiblePreparation } from '@/game/ai/plans/app/feasibility';
import {
  EMPTY_FACTION_PLANS,
  PLAN_DEFINITIONS,
  terminalPlan,
  type AssaultPlan,
  type FactionPlans,
  type PlanKind,
} from '@/game/ai/plans/domain/types';
import { isFactionPlans } from '@/game/ai/plans/domain/validation';
import type { AiOrder } from '@/game/ai/score';
import type { SimulationState } from '@/game/types';

export function previousFactionPlans(state: SimulationState, factionId: string): FactionPlans {
  const previous = state.aiPlans?.[factionId];
  return isFactionPlans(
    previous,
    new Set(state.territories.map((city) => city.id)),
    state.elapsedMs,
  )
    ? previous
    : EMPTY_FACTION_PLANS;
}

const IDLE_TIMEOUT_MS = 15_000;

const offensive = (
  action: AiAction,
): action is Exclude<AiAction, { type: 'convert' }> & { kind: 'attack' | 'expand' } =>
  action.type !== 'convert' && (action.kind === 'attack' || action.kind === 'expand');

function createPlan(
  state: SimulationState,
  kind: PlanKind,
  objectiveId: string,
  stagingId: string,
  resourceIds: readonly string[],
  factionId: string,
): AssaultPlan {
  return {
    id: `${factionId}:${kind}:${state.elapsedMs}:${objectiveId}`,
    kind,
    phase: 'prepare',
    objectiveId,
    stagingId,
    resourceIds,
    createdAtMs: state.elapsedMs,
    updatedAtMs: state.elapsedMs,
    expiresAtMs: state.elapsedMs + PLAN_DEFINITIONS[kind].maxDurationMs,
    secureSinceMs: null,
    reason: null,
  };
}

function cancel(
  plan: AssaultPlan,
  state: SimulationState,
  reason: AssaultPlan['reason'],
): AssaultPlan {
  return { ...plan, phase: 'cancel', reason, updatedAtMs: state.elapsedMs };
}

function advancePlan(
  plan: AssaultPlan | null,
  state: SimulationState,
  factionId: string,
): AssaultPlan | null {
  if (!plan || terminalPlan(plan)) return null;
  if (state.elapsedMs >= plan.expiresAtMs) return cancel(plan, state, 'timeout');
  const objective = state.territories.find((city) => city.id === plan.objectiveId);
  if (!objective) return cancel(plan, state, 'objective-lost');
  if (objective.owner === factionId) {
    const secureSinceMs = plan.secureSinceMs ?? state.elapsedMs;
    return {
      ...plan,
      secureSinceMs,
      updatedAtMs: state.elapsedMs,
      phase:
        !incomingThreat(state, objective.id, factionId) &&
        state.elapsedMs - secureSinceMs >= PLAN_DEFINITIONS[plan.kind].secureMs
          ? 'finish'
          : 'secure',
    };
  }
  if (plan.phase === 'secure') return cancel(plan, state, 'objective-lost');
  if (
    state.territories.find((city) => city.id === plan.stagingId)?.owner !== factionId ||
    (plan.kind === 'airfield-assault' && state.aircraft?.[plan.stagingId]?.owner !== factionId)
  )
    return cancel(plan, state, 'resources-lost');
  if (hasPendingPlanDelivery(state, plan, factionId))
    return { ...plan, updatedAtMs: state.elapsedMs };
  if (plan.kind !== 'airfield-assault' && state.elapsedMs - plan.updatedAtMs >= IDLE_TIMEOUT_MS)
    return cancel(plan, state, 'timeout');
  return plan;
}

export function hasPendingPlanDelivery(
  state: SimulationState,
  plan: AssaultPlan,
  factionId: string,
): boolean {
  return (
    state.transfers.some(
      (transfer) =>
        transfer.owner === factionId &&
        plan.resourceIds.includes(transfer.sourceId) &&
        (transfer.targetId === plan.objectiveId || transfer.targetId === plan.stagingId),
    ) ||
    Object.values(state.aircraft ?? {}).some(
      (plane) =>
        plane.owner === factionId &&
        plane.cargo > 0 &&
        (plane.phase === 'outbound' || plane.phase === 'unloading') &&
        plane.targetId === plan.objectiveId &&
        plan.resourceIds.includes(plane.homeId),
    )
  );
}

function reservations(plan: AssaultPlan | null): ReadonlySet<string> {
  return new Set(
    plan && !terminalPlan(plan) ? [...plan.resourceIds, plan.objectiveId, plan.stagingId] : [],
  );
}

function planAction(plan: AssaultPlan, candidates: readonly AiAction[]): AiAction | null {
  return (
    candidates.find(
      (action) =>
        action.type !== 'convert' &&
        action.targetId === plan.objectiveId &&
        (plan.kind === 'airfield-assault'
          ? action.type === 'airlift' && action.sourceId === plan.stagingId
          : plan.resourceIds.includes(action.sourceId)),
    ) ?? null
  );
}

/** Production-only policy over the same forecast-evaluated tactical candidates. */
export function decidePlans(
  state: SimulationState,
  factionId: string,
  tactical: AiAction | null,
  emergency: boolean,
  candidates: readonly AiAction[],
  preparation: AssemblyPreparation | undefined,
  budget: DecisionBudget,
  decisionIntervalMs: number,
  candidatesComplete = true,
  counterArtillery = false,
  siegeAttack?: AiOrder,
  airfield?: {
    readonly proposal?: AirfieldAssault;
    /** Undefined means the decision budget ran out before verification. */
    readonly supply: (plan: AssaultPlan, donorId: string) => AiOrder | null | undefined;
  },
): { action: AiAction | null; plans: FactionPlans } {
  const previous = previousFactionPlans(state, factionId);
  if (
    state.roundStatus !== 'playing' ||
    !state.rules.factions[factionId] ||
    factionId === 'neutral'
  )
    return { action: null, plans: previous };
  let main = advancePlan(previous.main, state, factionId);
  let counterattack = advancePlan(previous.counterattack, state, factionId);
  if (!emergency && !main && !counterattack && airfield?.proposal && tactical?.type === 'convert') {
    const { siteId, targetId, donorId } = airfield.proposal;
    main = createPlan(
      state,
      'airfield-assault',
      targetId,
      siteId,
      donorId ? [siteId, donorId] : [siteId],
      factionId,
    );
    return { action: tactical, plans: { main, counterattack } };
  }
  if (!emergency && !main && !counterattack && siegeAttack && tactical?.type === 'convert') {
    main = createPlan(
      state,
      'capture-hold',
      siegeAttack.targetId,
      siegeAttack.sourceId,
      [siegeAttack.sourceId],
      factionId,
    );
    return { action: tactical, plans: { main, counterattack } };
  }
  let preparationVerified = false;
  const cityIndex = new Map(state.territories.map((city, index) => [city.id, index]));
  const actionIndex = (action: AiAction) =>
    action.type === 'convert'
      ? state.territories.length ** 2 * 2 + cityIndex.get(action.cityId)!
      : (action.type === 'airlift' ? state.territories.length ** 2 : 0) +
        cityIndex.get(action.sourceId)! * state.territories.length +
        cityIndex.get(action.targetId)!;
  const ordered = [...candidates].sort(
    (a, b) => b.score - a.score || actionIndex(a) - actionIndex(b),
  );
  const counterReserved = reservations(counterattack);
  const availableAttack = (candidate: AiAction) =>
    offensive(candidate) &&
    !counterReserved.has(candidate.sourceId) &&
    !counterReserved.has(candidate.targetId);
  const attack =
    tactical && availableAttack(tactical) && offensive(tactical)
      ? tactical
      : ordered.find((candidate) => availableAttack(candidate) && offensive(candidate));
  if (!main && !counterArtillery && attack && offensive(attack))
    main = createPlan(
      state,
      'capture-hold',
      attack.targetId,
      attack.sourceId,
      [attack.sourceId],
      factionId,
    );
  if (
    !main &&
    !counterArtillery &&
    preparation &&
    !counterReserved.has(preparation.objectiveId) &&
    !preparation.resourceIds.some((resource) => counterReserved.has(resource)) &&
    !budget.expired()
  ) {
    preparationVerified =
      feasiblePreparation(state, preparation, factionId, budget, decisionIntervalMs) === true;
    if (preparationVerified)
      main = createPlan(
        state,
        'capture-hold',
        preparation.objectiveId,
        preparation.stagingId,
        preparation.resourceIds,
        factionId,
      );
  }

  // Home rescue, threatened-city relief, and an urgent Relay recapture bypass
  // reservations without replacing the objective or resetting its deadline.
  if (emergency) return { action: tactical, plans: { main, counterattack } };

  let action: AiAction | null = null;
  if (main && !terminalPlan(main)) {
    action = planAction(main, ordered);
    if (action)
      main = {
        ...main,
        phase: main.phase === 'secure' ? 'secure' : 'execute',
        updatedAtMs: state.elapsedMs,
      };
    else if (main.kind === 'airfield-assault') {
      const donor =
        main.phase === 'prepare'
          ? main.resourceIds.find((id) => id !== main!.stagingId)
          : undefined;
      if (donor && airfield && !budget.expired()) {
        const supply = airfield.supply(main, donor);
        if (supply) {
          action = { ...supply, type: 'ground' };
          main = { ...main, phase: 'execute', updatedAtMs: state.elapsedMs };
        } else if (supply === null) main = cancel(main, state, 'infeasible');
      } else if (
        !donor &&
        main.phase !== 'secure' &&
        state.aircraft?.[main.stagingId]?.phase === 'ready' &&
        !hasPendingPlanDelivery(state, main, factionId) &&
        candidatesComplete &&
        !budget.expired()
      )
        main = cancel(main, state, 'infeasible');
    } else if (
      (main.phase === 'prepare' ||
        (main.phase === 'execute' && !hasPendingPlanDelivery(state, main, factionId))) &&
      preparation?.objectiveId === main.objectiveId &&
      preparation.stagingId === main.stagingId &&
      !preparation.resourceIds.some((id) => counterReserved.has(id)) &&
      (main.phase === 'execute' || main.resourceIds.includes(preparation.order.sourceId))
    ) {
      const feasible =
        preparationVerified ||
        feasiblePreparation(
          state,
          {
            ...preparation,
            resourceIds: main.phase === 'execute' ? preparation.resourceIds : main.resourceIds,
          },
          factionId,
          budget,
          decisionIntervalMs,
        );
      if (feasible) {
        action = { ...preparation.order, type: 'ground' };
        main = {
          ...main,
          phase: 'prepare',
          resourceIds: main.phase === 'execute' ? preparation.resourceIds : main.resourceIds,
          updatedAtMs: state.elapsedMs,
        };
      } else if (feasible === false) main = cancel(main, state, 'infeasible');
    } else if (
      main.phase !== 'secure' &&
      !hasPendingPlanDelivery(state, main, factionId) &&
      candidatesComplete &&
      !budget.expired()
    )
      main = cancel(main, state, 'infeasible');
  }

  const reserved = reservations(main);
  // One genuine exposed-opponent opportunity, one source, no shared main army.
  if (!action && main && !terminalPlan(main) && !counterattack && !budget.expired()) {
    const opportunity = ordered.find(
      (candidate) =>
        offensive(candidate) &&
        !reserved.has(candidate.sourceId) &&
        !reserved.has(candidate.targetId) &&
        state.territories.some(
          (city) =>
            city.id === candidate.targetId && city.owner !== 'neutral' && city.owner !== factionId,
        ) &&
        state.transfers.some(
          (transfer) =>
            transfer.sourceId === candidate.targetId &&
            transfer.owner !== factionId &&
            transfer.owner !== 'neutral',
        ),
    );
    if (opportunity && offensive(opportunity))
      counterattack = createPlan(
        state,
        'limited-counterattack',
        opportunity.targetId,
        opportunity.sourceId,
        [opportunity.sourceId],
        factionId,
      );
  }
  if (!action && counterattack && !terminalPlan(counterattack)) {
    const counterAction = planAction(counterattack, ordered);
    if (counterattack.phase === 'prepare' && counterAction) {
      action = counterAction;
      counterattack = { ...counterattack, phase: 'execute', updatedAtMs: state.elapsedMs };
    } else if (counterattack.phase === 'secure') action = counterAction;
    else if (
      candidatesComplete &&
      !hasPendingPlanDelivery(state, counterattack, factionId) &&
      !budget.expired()
    )
      counterattack = cancel(counterattack, state, 'infeasible');
  }
  // A safe counterbattery purchase may use an uncommitted city while plans
  // wait, but never interrupts a ready main/counterattack action or spends their army.
  const counterReservations = reservations(counterattack);
  if (
    !action &&
    counterArtillery &&
    tactical?.type === 'convert' &&
    tactical.cityType === 'artillery' &&
    !reserved.has(tactical.cityId) &&
    !counterReservations.has(tactical.cityId)
  )
    action = tactical;

  // Independent neutral expansion uses only already forecast-evaluated actions,
  // after both plans have had priority. It never creates another persistent plan.
  if (!action && main && !terminalPlan(main))
    action =
      ordered.find(
        (candidate) =>
          offensive(candidate) &&
          state.territories.some(
            (city) => city.id === candidate.targetId && city.owner === 'neutral',
          ) &&
          !reserved.has(candidate.sourceId) &&
          !reserved.has(candidate.targetId) &&
          !counterReservations.has(candidate.sourceId) &&
          !counterReservations.has(candidate.targetId),
      ) ?? null;

  // Never spend a committed army on unrelated redistribution or role conversion.
  const preparationOrder =
    tactical?.type === 'ground' &&
    preparation &&
    tactical.sourceId === preparation.order.sourceId &&
    tactical.targetId === preparation.order.targetId;
  const unplannedAirfieldSupply =
    main?.kind === 'airfield-assault' &&
    tactical?.type !== 'convert' &&
    tactical?.targetId === main.stagingId;
  if (
    !action &&
    tactical &&
    !offensive(tactical) &&
    !preparationOrder &&
    !unplannedAirfieldSupply
  ) {
    const sourceId = tactical.type === 'convert' ? tactical.cityId : tactical.sourceId;
    if (!reserved.has(sourceId) && !counterReservations.has(sourceId)) action = tactical;
  }
  return { action, plans: { main, counterattack } };
}
