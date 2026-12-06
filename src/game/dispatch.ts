import { canGroundOrder } from './ground-access';
import { createRoute } from './route';
import { getFactionRules } from './rules';
import { BATCH_SIZE } from './settings';
import type { Terrain } from './terrain/types';
import type { Faction, SimulationState, Transfer } from './types';

export function dispatchUnits(
  state: SimulationState,
  sourceId: string,
  targetId: string,
  faction: Faction = 'player',
  terrain?: Terrain,
  reserve = 1,
  maximumUnits = Infinity,
): SimulationState {
  if (state.roundStatus !== 'playing') return state;
  const source = state.territories.find((node) => node.id === sourceId);
  const target = state.territories.find((node) => node.id === targetId);
  if (!source || !target || source === target || source.owner !== faction || source.units < 2)
    return state;

  if (!canGroundOrder(state, source, target, faction, terrain ?? state.terrain)) return state;
  const rules = getFactionRules(state, faction);
  const route = createRoute(source, target, rules);

  // Queued troops are still inside the city: replace their order, never airborne groups.
  const transfers = state.transfers.filter(
    (t) => t.sourceId !== sourceId || t.owner !== faction || t.elapsedMs >= 0,
  );
  const units = Math.min(source.units - reserve, maximumUnits);
  if (units <= 0) return state;
  const batches: Transfer[] = [];
  for (let sent = 0; sent < units; sent += BATCH_SIZE) {
    const index = batches.length;
    const count = Math.min(BATCH_SIZE, units - sent);
    batches.push({
      id: state.nextTransferId + index,
      sourceId,
      targetId,
      owner: faction,
      units: count,
      formationSize: count,
      dotSlots: Array.from({ length: count }, (_, slot) => slot),
      ...route,
      // Negative elapsed time reserves a batch until its launch time.
      elapsedMs: index === 0 ? 0 : -index * rules.batchIntervalMs,
    });
  }
  return {
    ...state,
    territories: state.territories.map((node) =>
      node === source ? { ...node, units: node.units - batches[0].units } : node,
    ),
    transfers: [...transfers, ...batches],
    nextTransferId: state.nextTransferId + batches.length,
  };
}
