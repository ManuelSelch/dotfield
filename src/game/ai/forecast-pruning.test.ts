import { expect, it } from 'vitest';

import { dispatchUnits } from '@/game/dispatch';
import { createSimulation } from '@/game/state';

import { DEFAULT_AI } from './config';
import { chooseOrder } from './decision';
import { forecastCallCount, resetForecastCalls } from './forecast';

it('skips the proposed reinforcement forecast when known attacks leave the target healthy', () => {
  const initial = createSimulation(
    [
      { id: 'donor', owner: 'enemy', units: 50, x: 0, y: 0 },
      { id: 'front', owner: 'enemy', units: 100, x: 100, y: 0 },
      { id: 'attacker', owner: 'player', units: 7, x: 200, y: 0 },
    ],
    { unitsPerSecond: 0 },
  );
  const attacked = dispatchUnits(initial, 'attacker', 'front', 'player');
  const state = {
    ...attacked,
    territories: attacked.territories.map((city) =>
      city.id === 'attacker' ? { ...city, units: 1000 } : city,
    ),
  };
  const snapshot = structuredClone(state);
  resetForecastCalls();

  const action = chooseOrder(state);

  expect(action).toBeNull();
  expect(forecastCallCount()).toBe(1);
  expect(state).toEqual(snapshot);
});

it('still forecasts and rescues a friendly city that would fall without reinforcement', () => {
  const state = createSimulation(
    [
      { id: 'donor', owner: 'enemy', units: 50, x: 0, y: 0 },
      { id: 'front', owner: 'enemy', units: 2, x: 100, y: 0 },
      { id: 'attacker', owner: 'player', units: 30, x: 250, y: 0 },
    ],
    { unitsPerSecond: 0 },
  );
  const attacked = dispatchUnits(state, 'attacker', 'front', 'player');
  resetForecastCalls();

  const action = chooseOrder(attacked, DEFAULT_AI);

  expect(action).toMatchObject({ kind: 'reinforce', sourceId: 'donor', targetId: 'front' });
  expect(forecastCallCount()).toBeGreaterThanOrEqual(2);
});
