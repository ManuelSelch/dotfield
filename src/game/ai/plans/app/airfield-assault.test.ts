import { expect, it } from 'vitest';

import { applyAiAction, choosePlannedActionWithTrace } from '@/game/ai/actions';
import { DEFAULT_AI } from '@/game/ai/config';
import { forecastBattle } from '@/game/ai/forecast';
import { isFactionPlans } from '@/game/ai/plans/domain/validation';
import { readSavedGame, writeSavedGame } from '@/game/persistence';
import { createSimulation } from '@/game/state';
import { createTerrain } from '@/game/terrain/terrain';
import type { SimulationState } from '@/game/types';

function opening(targetUnits = 43, sideUnits = 5) {
  const terrain = createTerrain({
    bounds: { minX: 0, minY: 0, maxX: 360, maxY: 480 },
    crossings: [],
    barriers: [
      { id: 'ridge', kind: 'mountain', bounds: { minX: 175, minY: 1, maxX: 185, maxY: 479 } },
    ],
  });
  return createSimulation(
    [
      { id: 'home', owner: 'enemy', units: 1, x: 25, y: 440 },
      { id: 'donor', owner: 'enemy', units: 48, x: 35, y: 250 },
      { id: 'base', owner: 'enemy', units: 34, x: 140, y: 240 },
      { id: 'side-city', owner: 'neutral', units: sideUnits, x: 30, y: 130 },
      { id: 'landing', owner: 'player', units: targetUnits, x: 280, y: 240 },
    ],
    { unitsPerSecond: 0 },
    undefined,
    terrain,
  );
}

function decide(state: SimulationState) {
  const result = choosePlannedActionWithTrace(state);
  expect(
    isFactionPlans(
      result.plans,
      new Set(state.territories.map((city) => city.id)),
      state.elapsedMs,
    ),
  ).toBe(true);
  return {
    ...result,
    state: {
      ...(result.action ? applyAiAction(state, result.action, 'enemy') : state),
      aiPlans: { enemy: result.plans },
    },
  };
}

it('reserves one donor and a cross-ridge landing before building, then supplies and flies', () => {
  const initial = opening();
  const build = decide(initial);

  expect(build.action).toMatchObject({ type: 'convert', cityType: 'airfield' });
  const plan = build.plans.main!;
  expect(plan).toMatchObject({
    kind: 'airfield-assault',
    phase: 'prepare',
    objectiveId: 'landing',
  });
  expect(plan.resourceIds).toHaveLength(2);
  const donor = plan.resourceIds.find((id) => id !== plan.stagingId);
  const supply = decide(forecastBattle(build.state, DEFAULT_AI.decisionIntervalMs));

  expect(supply.action).toMatchObject({
    type: 'ground',
    kind: 'reinforce',
    sourceId: donor,
    targetId: plan.stagingId,
  });
  expect(supply.plans.main?.id).toBe(plan.id);
  const waiting = decide(forecastBattle(supply.state, 16_000));
  expect(waiting.action).not.toMatchObject({ sourceId: donor });
  const aircraft = waiting.state.aircraft?.[plan.stagingId];
  expect(aircraft?.phase).toBe('preparing');
  expect(waiting.plans.main).toMatchObject({ id: plan.id, phase: 'execute' });

  let raw = '';
  writeSavedGame(
    { state: waiting.state, territories: initial.territories, ai: null, phase: 'paused' },
    {
      setItem: (_key, value) => {
        raw = value;
      },
    },
  );
  const restored = readSavedGame({ getItem: () => raw })!;
  expect(restored.state.aiPlans?.enemy.main?.id).toBe(plan.id);
  const ready = decide(forecastBattle(restored.state, 3_000));

  expect(ready.action).toMatchObject({
    type: 'airlift',
    sourceId: plan.stagingId,
    targetId: 'landing',
  });
  expect(ready.plans.main?.id).toBe(plan.id);
  const landed = forecastBattle(ready.state, 10_000);
  expect(landed.territories.find((city) => city.id === 'landing')?.owner).toBe('enemy');
});

it('skips the supply order if the new airfield already has enough troops', () => {
  const initial = opening();
  const built = decide({
    ...initial,
    territories: initial.territories.map((city) =>
      city.id === 'base' ? { ...city, units: 90 } : city,
    ),
  });
  const plan = built.plans.main;

  expect(built.action).toMatchObject({ type: 'convert', cityType: 'airfield', cityId: 'base' });
  expect(plan?.resourceIds).toEqual(['base']);
  const airborne = decide(forecastBattle(built.state, 20_000));
  expect(airborne.action).toMatchObject({ type: 'airlift', sourceId: 'base', targetId: 'landing' });
});

it('prefers expansion if all the staged troops still cannot take the landing', () => {
  expect(decide(opening(95)).action).toMatchObject({
    type: 'ground',
    kind: 'expand',
    targetId: 'side-city',
  });
});

it('does not send a committed donor once the landing is reinforced beyond the flight capacity', () => {
  const built = decide(opening(43, 150));
  expect(built.action).toMatchObject({ type: 'convert', cityType: 'airfield' });
  const changed = {
    ...built.state,
    territories: built.state.territories.map((city) =>
      city.id === 'landing' ? { ...city, units: 160 } : city,
    ),
  };

  const result = decide(forecastBattle(changed, DEFAULT_AI.decisionIntervalMs));

  expect(result.action).not.toMatchObject({
    type: 'ground',
    targetId: built.plans.main?.stagingId,
  });
  expect(result.plans.main).toMatchObject({
    id: built.plans.main?.id,
    phase: 'cancel',
    reason: 'infeasible',
  });
});
