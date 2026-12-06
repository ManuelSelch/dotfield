import { expect, it } from 'vitest';

import { dispatchUnits } from '@/game/dispatch';
import { createSimulation } from '@/game/state';
import { createTerrain } from '@/game/terrain/terrain';
import type { SimulationState, Territory } from '@/game/types';
import { advanceWorldStep } from '@/game/world-step';

import { chooseActionWithTrace, choosePlannedActionWithTrace } from './actions';
import { createBudget } from './budget';
import { DEFAULT_AI } from './config';
import { resetForecastCalls, forecastCallCount } from './forecast';
import type { AssaultPlan } from './plans/domain/types';

const city = (id: string, owner: string, units: number, x: number, y: number): Territory => ({
  id,
  owner,
  units,
  x,
  y,
});

function board(): SimulationState {
  const nodes: Territory[] = [];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++)
      nodes.push(
        city(`c${row}${col}`, row === 0 ? 'enemy' : 'player', 30, 50 + col * 110, 50 + row * 130),
      );

  return createSimulation(nodes, undefined, undefined, undefined, {
    cityId: 'c20',
    activateAtMs: 0,
    targetMs: 600_000,
  });
}

it('reserves the remaining deadline for later phases and reports partial truncation', () => {
  let time = 0;
  const budget = createBudget({ budgetMs: 100, now: () => time });
  const ground = budget.portion(0.5);

  time = 50;

  expect(ground.expired()).toBe(true);
  expect(budget.expired()).toBe(false);
  expect(budget.truncated()).toBe(true);

  const planning = budget.portion(0.5);
  time = 74;
  expect(planning.expired()).toBe(false);
  time = 75;
  expect(planning.expired()).toBe(true);
  time = 100;
  expect(budget.expired()).toBe(true);
});

it('keeps unused phase time available and never extends the parent deadline', () => {
  let time = 0;
  const budget = createBudget({ budgetMs: 100, now: () => time });
  budget.portion(0.5);
  time = 10;
  const next = budget.portion(1);

  time = 99;
  expect(next.expired()).toBe(false);
  time = 100;
  expect(next.expired()).toBe(true);
});

it('an unlimited or generous budget selects exactly the unbudgeted action', () => {
  const base = chooseActionWithTrace(board(), DEFAULT_AI, 'enemy');
  expect(
    chooseActionWithTrace(board(), DEFAULT_AI, 'enemy', { budgetMs: Infinity, now: () => 0 })
      .action,
  ).toEqual(base.action);
  expect(
    chooseActionWithTrace(board(), DEFAULT_AI, 'enemy', { budgetMs: 100_000, now: () => 0 }).action,
  ).toEqual(base.action);
});

it('an expired budget completes with no forecasts and records the truncation', () => {
  resetForecastCalls();
  const result = chooseActionWithTrace(board(), DEFAULT_AI, 'enemy', { budgetMs: 0, now: () => 0 });
  expect(forecastCallCount()).toBe(0);
  expect(result.trace.blockers.some((blocker) => blocker.reason === 'decision-budget')).toBe(true);
});

it('leaves time to verify an assault preparation after ground enumeration is truncated', () => {
  const state = createSimulation([
    city('staging', 'enemy', 50, 180, 300),
    city('base', 'enemy', 50, 60, 420),
    city('east', 'enemy', 50, 300, 420),
    city('rear', 'enemy', 50, 180, 460),
    city('west', 'enemy', 50, 40, 300),
    city('objective', 'neutral', 240, 180, 160),
  ]);
  let time = 0;

  const result = choosePlannedActionWithTrace(state, DEFAULT_AI, 'enemy', {
    budgetMs: 45,
    now: () => time++,
  });

  expect(result.plans.main).toMatchObject({ phase: 'prepare', objectiveId: 'objective' });
  expect(result.action).toMatchObject({ kind: 'reinforce', targetId: 'staging' });
  expect(result.trace.blockers.some((blocker) => blocker.reason === 'decision-budget')).toBe(true);
});

it('evaluates a late-map threatened city before optional rear redistribution', () => {
  const state = createSimulation(
    [
      city('rear', 'enemy', 80, 0, 0),
      city('sink', 'enemy', 10, 0, 200),
      city('guard', 'enemy', 40, 300, 0),
      city('threatened', 'enemy', 2, 300, 50),
      city('attacker', 'player', 25, 300, 150),
    ],
    { unitsPerSecond: 0 },
  );
  const attacked = dispatchUnits(state, 'attacker', 'threatened', 'player');
  resetForecastCalls();

  const result = chooseActionWithTrace(attacked, DEFAULT_AI, 'enemy', {
    budgetMs: 4,
    now: forecastCallCount,
  });

  expect(result.action).toMatchObject({
    type: 'ground',
    kind: 'reinforce',
    sourceId: 'guard',
    targetId: 'threatened',
  });
});

it('still evaluates a useful flight after ground supplies exhaust their time window', () => {
  const terrain = createTerrain({
    bounds: { minX: -100, minY: -100, maxX: 600, maxY: 600 },
    crossings: [],
    barriers: [
      { id: 'ridge', kind: 'mountain', bounds: { minX: 150, minY: -90, maxX: 180, maxY: 590 } },
    ],
  });
  const state = advanceWorldStep(
    createSimulation(
      [
        city('rear', 'enemy', 50, 0, 400),
        city('donor', 'enemy', 50, 0, 300),
        { ...city('air', 'enemy', 41, 0, 0), cityType: 'airfield' },
        city('target', 'player', 5, 300, 0),
      ],
      { unitsPerSecond: 0 },
      undefined,
      terrain,
    ),
    20_000,
  );
  resetForecastCalls();

  const result = chooseActionWithTrace(state, DEFAULT_AI, 'enemy', {
    budgetMs: 6,
    now: forecastCallCount,
  });

  expect(result.action).toMatchObject({ type: 'airlift', sourceId: 'air', targetId: 'target' });
  expect(result.trace.blockers.some((blocker) => blocker.reason === 'decision-budget')).toBe(true);
});

it('still considers useful artillery after optional ground logistics are truncated', () => {
  const state = createSimulation(
    [
      city('rear', 'enemy', 50, -300, 0),
      city('donor', 'enemy', 50, -200, 0),
      city('front', 'enemy', 100, 0, 0),
      city('target', 'player', 1000, 100, 0),
    ],
    { unitsPerSecond: 0 },
  );
  resetForecastCalls();

  const result = chooseActionWithTrace(state, DEFAULT_AI, 'enemy', {
    budgetMs: 6,
    now: forecastCallCount,
  });

  expect(result.action).toMatchObject({ type: 'convert', cityId: 'front', cityType: 'artillery' });
  expect(result.trace.blockers.some((blocker) => blocker.reason === 'decision-budget')).toBe(true);
});

it('starts no further forecast when one running forecast overruns the entire decision', () => {
  resetForecastCalls();

  const result = chooseActionWithTrace(board(), DEFAULT_AI, 'enemy', {
    budgetMs: 0.5,
    now: forecastCallCount,
  });

  expect(result.action).toBeNull();
  expect(forecastCallCount()).toBe(1);
  expect(result.trace.blockers.some((blocker) => blocker.reason === 'decision-budget')).toBe(true);
});

it('preserves original map-order score ties despite evaluating nearby objectives first', () => {
  const state = createSimulation(
    [
      city('army', 'enemy', 50, 0, 0),
      city('far-first', 'neutral', 5, 200, 0),
      city('near-later', 'neutral', 5, 20, 0),
    ],
    { unitsPerSecond: 0 },
  );

  const result = chooseActionWithTrace(state, { ...DEFAULT_AI, travelCostPerSecond: 0 });

  expect(result.action).toMatchObject({ sourceId: 'army', targetId: 'far-first' });
});

it.each(['main', 'counterattack'] as const)(
  'retains a valid %s plan when its route was not reached before ground truncation',
  (slot) => {
    const state = createSimulation(
      [
        city('guard', 'enemy', 40, 0, 0),
        city('safe', 'enemy', 100, 0, 50),
        city('attacker', 'player', 10, 0, 150),
        city('army', 'enemy', 50, 500, 0),
        city('objective', 'neutral', 5, 550, 0),
      ],
      { unitsPerSecond: 0 },
    );
    const plan: AssaultPlan = {
      id: 'existing',
      kind: slot === 'main' ? 'capture-hold' : 'limited-counterattack',
      phase: 'execute',
      objectiveId: 'objective',
      stagingId: 'army',
      resourceIds: ['army'],
      createdAtMs: 0,
      updatedAtMs: 0,
      expiresAtMs: 15_000,
      secureSinceMs: null,
      reason: null,
    };
    const attacked = dispatchUnits(state, 'attacker', 'safe', 'player');
    const planned = {
      ...attacked,
      aiPlans: {
        enemy: {
          main: slot === 'main' ? plan : null,
          counterattack: slot === 'counterattack' ? plan : null,
        },
      },
    };
    resetForecastCalls();

    const result = choosePlannedActionWithTrace(planned, DEFAULT_AI, 'enemy', {
      budgetMs: 4,
      now: forecastCallCount,
    });

    expect(result.plans[slot]).toMatchObject({ id: plan.id, phase: 'execute', reason: null });
    expect(result.trace.blockers.some((blocker) => blocker.reason === 'decision-budget')).toBe(
      true,
    );
  },
);

it('keeps map-order ties for independent expansions in the persistent coordinator', () => {
  const state = createSimulation(
    [
      city('army', 'enemy', 1, 0, 0),
      city('held', 'enemy', 1, 100, 0),
      city('explorer', 'enemy', 50, 0, 300),
      city('far-first', 'neutral', 5, 200, 300),
      city('near-later', 'neutral', 5, 20, 300),
      city('opponent', 'player', 1000, 600, 600),
    ],
    { unitsPerSecond: 0 },
  );
  const main: AssaultPlan = {
    id: 'existing',
    kind: 'capture-hold',
    phase: 'secure',
    objectiveId: 'held',
    stagingId: 'army',
    resourceIds: ['army'],
    createdAtMs: 0,
    updatedAtMs: 0,
    expiresAtMs: 90_000,
    secureSinceMs: 0,
    reason: null,
  };

  const result = choosePlannedActionWithTrace(
    { ...state, aiPlans: { enemy: { main, counterattack: null } } },
    { ...DEFAULT_AI, travelCostPerSecond: 0 },
  );

  expect(result.action).toMatchObject({ sourceId: 'explorer', targetId: 'far-first' });
});

it('a budgeted decision never runs more forecasts than an unbudgeted one', () => {
  resetForecastCalls();
  chooseActionWithTrace(board(), DEFAULT_AI, 'enemy');
  const full = forecastCallCount();
  resetForecastCalls();
  chooseActionWithTrace(board(), DEFAULT_AI, 'enemy', { budgetMs: 0, now: () => 0 });
  expect(forecastCallCount()).toBeLessThan(full);
});
