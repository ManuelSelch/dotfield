import { dispatchUnits } from '@/game/dispatch';
import type { GameEventSink } from '@/game/events';
import { canGroundOrder } from '@/game/ground-access';
import { getFactionRules } from '@/game/rules';
import { BATCH_SIZE } from '@/game/settings';
import type { SimulationState } from '@/game/types';

import type { SupplyRoute } from './types';

export const SUPPLY_RESERVE = 10;

export function routeWouldCycle(
  routes: readonly SupplyRoute[],
  sourceId: string,
  targetId: string,
): boolean {
  const seen = new Set([sourceId]);
  let id: string | undefined = targetId;
  while (id !== undefined) {
    if (seen.has(id)) return true;
    seen.add(id);
    id = routes.find((route) => route.sourceId === id)?.targetId;
  }
  return false;
}

export function setSupplyRoute(
  state: SimulationState,
  sourceId: string,
  targetId: string,
): SimulationState {
  if (state.roundStatus !== 'playing') return state;
  const source = state.territories.find((c) => c.id === sourceId),
    target = state.territories.find((c) => c.id === targetId);
  if (
    !source ||
    !target ||
    source.owner !== 'player' ||
    target.owner !== 'player' ||
    !canGroundOrder(state, source, target)
  )
    return state;
  const routes = (state.supplyRoutes ?? []).filter((r) => r.sourceId !== sourceId);
  if (routeWouldCycle(routes, sourceId, targetId)) return state;
  return {
    ...state,
    supplyRoutes: [
      ...routes,
      { sourceId, targetId, owner: 'player', status: 'active', nextDispatchMs: state.elapsedMs },
    ],
    transfers: state.transfers.filter(
      (t) => t.sourceId !== sourceId || t.owner !== 'player' || t.elapsedMs >= 0,
    ),
  };
}

export function removeSupplyRoute(state: SimulationState, sourceId: string): SimulationState {
  if (state.roundStatus !== 'playing' || !state.supplyRoutes?.some((r) => r.sourceId === sourceId))
    return state;
  return { ...state, supplyRoutes: state.supplyRoutes.filter((r) => r.sourceId !== sourceId) };
}

export function suspendSupplyRoute(state: SimulationState, sourceId: string): SimulationState {
  if (!state.supplyRoutes?.some((r) => r.sourceId === sourceId && r.status === 'active'))
    return state;
  return {
    ...state,
    supplyRoutes: state.supplyRoutes.map((r) =>
      r.sourceId === sourceId ? { ...r, status: 'manual' } : r,
    ),
  };
}

export function tickSupplyRoutes(
  state: SimulationState,
  emit?: GameEventSink,
  captured: ReadonlySet<string> = new Set(),
): SimulationState {
  if (state.roundStatus !== 'playing' || !state.supplyRoutes?.length) return state;
  let next = state;
  const routes = state.supplyRoutes.map((route): SupplyRoute => {
    if (route.status !== 'active') return route;
    const source = next.territories.find((c) => c.id === route.sourceId),
      target = next.territories.find((c) => c.id === route.targetId);
    const status =
      !source ||
      !target ||
      source.owner !== route.owner ||
      target.owner !== route.owner ||
      captured.has(route.sourceId) ||
      captured.has(route.targetId)
        ? 'lost'
        : !canGroundOrder(next, source, target, route.owner)
          ? 'blocked'
          : null;
    if (status) {
      emit?.({
        atMs: next.elapsedMs,
        kind: 'supply-route',
        origin: 'simulation',
        factionId: route.owner,
        data: {
          action: 'suspended',
          sourceId: route.sourceId,
          targetId: route.targetId,
          reason: status,
        },
      });
      return { ...route, status };
    }
    if (
      next.elapsedMs + 1e-7 < route.nextDispatchMs ||
      source!.units <= SUPPLY_RESERVE ||
      next.transfers.some(
        (t) => t.sourceId === route.sourceId && t.owner === route.owner && t.elapsedMs < 0,
      )
    )
      return route;
    next = dispatchUnits(
      next,
      route.sourceId,
      route.targetId,
      route.owner,
      undefined,
      SUPPLY_RESERVE,
      BATCH_SIZE,
    );
    return {
      ...route,
      nextDispatchMs: next.elapsedMs + getFactionRules(next, route.owner).batchIntervalMs,
    };
  });
  return routes.every((route, i) => route === state.supplyRoutes![i])
    ? next
    : { ...next, supplyRoutes: routes };
}
