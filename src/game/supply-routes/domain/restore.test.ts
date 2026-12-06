import { describe, expect, it } from 'vitest';

import { readSavedGame, writeSavedGame } from '@/game/persistence';
import { createSimulation } from '@/game/state';
import type { SimulationState } from '@/game/types';

import { restoreSupplyRoutes } from './restore';
import { setSupplyRoute, tickSupplyRoutes } from './routes';

const cities = [
  { id: 'a', owner: 'player', units: 30, x: 50, y: 350 },
  { id: 'b', owner: 'player', units: 10, x: 150, y: 350 },
  { id: 'c', owner: 'enemy', units: 20, x: 100, y: 50 },
];
const opening = createSimulation(cities);
const state = tickSupplyRoutes(setSupplyRoute(opening, 'a', 'b'));

describe('saved supply routes', () => {
  it('round-trips an active route, cadence and committed batch', () => {
    let raw = '';
    const storage = {
      getItem: () => raw,
      setItem: (_key: string, value: string) => {
        raw = value;
      },
    };
    writeSavedGame({ territories: cities, state, phase: 'paused', ai: null }, storage);

    expect(readSavedGame(storage)?.state).toEqual(state);
    expect(restoreSupplyRoutes(state)).toEqual(state.supplyRoutes);
  });
  it.each([
    null,
    {},
    [{ ...state.supplyRoutes![0], sourceId: 'missing' }],
    [{ ...state.supplyRoutes![0], nextDispatchMs: Infinity }],
    [{ ...state.supplyRoutes![0], nextDispatchMs: -1 }],
    [{ ...state.supplyRoutes![0], nextDispatchMs: 99999 }],
    [{ ...state.supplyRoutes![0], owner: 'enemy' }],
    [{ ...state.supplyRoutes![0], status: 'invalid' }],
    [state.supplyRoutes![0], state.supplyRoutes![0]],
    [state.supplyRoutes![0], { ...state.supplyRoutes![0], sourceId: 'b', targetId: 'a' }],
  ])('rejects malformed, duplicate or cyclic routes: %j', (routes) => {
    const corrupt = { ...state, supplyRoutes: routes } as unknown as SimulationState;
    expect(() => restoreSupplyRoutes(corrupt)).toThrow();
    expect(
      readSavedGame({
        getItem: () =>
          JSON.stringify({ state: corrupt, territories: cities, phase: 'paused', ai: null }),
      }),
    ).toBeNull();
  });
});
