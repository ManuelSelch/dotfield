import { getFactionRules } from '@/game/rules';
import type { SimulationState } from '@/game/types';

import { routeWouldCycle } from './routes';
import type { SupplyRoute } from './types';

export function restoreSupplyRoutes(state: SimulationState): readonly SupplyRoute[] | undefined {
  const raw: unknown = state.supplyRoutes;
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length > state.territories.length)
    throw new RangeError('Invalid supply routes.');
  const routes: SupplyRoute[] = [];
  for (const value of raw) {
    if (!value || typeof value !== 'object') throw new RangeError('Invalid supply route.');
    const r = value as SupplyRoute;
    if (
      typeof r.sourceId !== 'string' ||
      typeof r.targetId !== 'string' ||
      r.owner !== 'player' ||
      r.sourceId === r.targetId ||
      !state.territories.some((c) => c.id === r.sourceId) ||
      !state.territories.some((c) => c.id === r.targetId) ||
      !['active', 'manual', 'lost', 'blocked'].includes(r.status) ||
      !Number.isFinite(r.nextDispatchMs) ||
      r.nextDispatchMs < 0 ||
      r.nextDispatchMs >
        state.elapsedMs + getFactionRules(state, 'player').batchIntervalMs + 1e-7 ||
      routes.some((previous) => previous.sourceId === r.sourceId) ||
      routeWouldCycle(routes, r.sourceId, r.targetId)
    )
      throw new RangeError('Invalid supply route.');
    routes.push({
      sourceId: r.sourceId,
      targetId: r.targetId,
      owner: r.owner,
      status: r.status,
      nextDispatchMs: r.nextDispatchMs,
    });
  }
  return routes;
}
