import { expect, it } from 'vitest';

import { applyAiAction, choosePlannedActionWithTrace } from '@/game/ai/actions';
import { resolveAiBehavior } from '@/game/ai/behaviors';
import { DEFAULT_AI } from '@/game/ai/config';
import { forecastBattle, forecastCallCount, resetForecastCalls } from '@/game/ai/forecast';
import { decidePlans } from '@/game/ai/plans/app/decision';
import { isFactionPlans } from '@/game/ai/plans/domain/validation';
import { createAircraft } from '@/game/aircraft';
import { dispatchUnits } from '@/game/dispatch';
import { createSimulation } from '@/game/state';
import type { SimulationState } from '@/game/types';

it('retains a capture objective and committed source when another target becomes cheaper', () => {
  const state = createSimulation(
    [
      { id: 'army', owner: 'enemy', units: 90, x: 0, y: 0 },
      { id: 'objective', owner: 'neutral', units: 10, x: 100, y: 0 },
      { id: 'other', owner: 'player', units: 200, x: 100, y: 100 },
    ],
    { unitsPerSecond: 0 },
  );
  const first = choosePlannedActionWithTrace(state, DEFAULT_AI);
  expect(first.plans.main).toMatchObject({ objectiveId: 'objective', resourceIds: ['army'] });

  const next = {
    ...state,
    aiPlans: { enemy: first.plans },
    territories: state.territories.map((city) =>
      city.id === 'other' ? { ...city, units: 1 } : city,
    ),
  };
  const second = choosePlannedActionWithTrace(next, DEFAULT_AI);

  expect(second.plans.main?.id).toBe(first.plans.main?.id);
  expect(second.action).toMatchObject({ targetId: 'objective' });
});

function assemblyBoard(): SimulationState {
  return createSimulation([
    { id: 'staging', owner: 'enemy', units: 50, x: 180, y: 300 },
    { id: 'base', owner: 'enemy', units: 50, x: 60, y: 420 },
    { id: 'east', owner: 'enemy', units: 50, x: 300, y: 420 },
    { id: 'rear', owner: 'enemy', units: 50, x: 180, y: 460 },
    { id: 'west', owner: 'enemy', units: 50, x: 40, y: 300 },
    { id: 'objective', owner: 'neutral', units: 240, x: 180, y: 160 },
  ]);
}

it('prepares, executes and secures one fixed bridgehead using only real supplies', () => {
  let state = assemblyBoard();
  const config = resolveAiBehavior('aggressive');
  const first = choosePlannedActionWithTrace(state, config);
  expect(first.plans.main).toMatchObject({
    phase: 'prepare',
    objectiveId: 'objective',
    stagingId: 'staging',
  });
  expect(first.action).toMatchObject({ type: 'ground', kind: 'reinforce', targetId: 'staging' });
  const phases = new Set<string>();
  const snapshot = structuredClone(state);
  for (let i = 0; i < 80; i++) {
    const result = choosePlannedActionWithTrace(state, config);
    expect(
      isFactionPlans(
        result.plans,
        new Set(state.territories.map((city) => city.id)),
        state.elapsedMs,
      ),
    ).toBe(true);
    const plan = result.plans.main;
    if (!plan || plan.id !== first.plans.main?.id) break;
    phases.add(plan.phase);
    expect(plan.resourceIds).toEqual(first.plans.main.resourceIds);
    state = { ...state, aiPlans: { enemy: result.plans } };
    if (result.action) state = applyAiAction(state, result.action, 'enemy');
    state = forecastBattle(state, config.decisionIntervalMs);
    if (plan.phase === 'finish') break;
  }
  expect(phases).toEqual(new Set(['prepare', 'execute', 'secure', 'finish']));
  expect(state.territories.find((city) => city.id === 'objective')?.owner).toBe('enemy');
  expect(snapshot.aiPlans).toBeUndefined();
});

it('cancels a plan when its staging army is lost or its deadline expires', () => {
  const state = assemblyBoard();
  const first = choosePlannedActionWithTrace(state, DEFAULT_AI);
  expect(first.plans.main).not.toBeNull();
  const saved = { ...state, aiPlans: { enemy: first.plans } };
  const lost = {
    ...saved,
    territories: saved.territories.map((city) =>
      city.id === 'staging' ? { ...city, owner: 'player' } : city,
    ),
  };
  expect(choosePlannedActionWithTrace(lost).plans.main).toMatchObject({
    phase: 'cancel',
    reason: 'resources-lost',
  });
  expect(
    choosePlannedActionWithTrace({ ...saved, elapsedMs: first.plans.main!.expiresAtMs }).plans.main,
  ).toMatchObject({ phase: 'cancel', reason: 'timeout' });
});

it('uses at most one independent, one-source counterattack against a departing opponent', () => {
  const initial = createSimulation(
    [
      { id: 'army', owner: 'enemy', units: 90, x: 0, y: 0 },
      { id: 'objective', owner: 'neutral', units: 5, x: 80, y: 0 },
      { id: 'raider', owner: 'enemy', units: 1, x: 200, y: 100 },
      { id: 'exposed', owner: 'player', units: 200, x: 300, y: 100 },
      { id: 'sink', owner: 'player', units: 1000, x: 600, y: 100 },
    ],
    { unitsPerSecond: 0 },
  );
  const first = choosePlannedActionWithTrace(initial);
  expect(first.action).toMatchObject({ sourceId: 'army', targetId: 'objective' });
  let state = applyAiAction(
    { ...initial, aiPlans: { enemy: first.plans } },
    first.action!,
    'enemy',
  );
  state = {
    ...state,
    territories: state.territories.map((city) =>
      city.id === 'raider'
        ? { ...city, units: 60 }
        : city.id === 'exposed'
          ? { ...city, units: 20 }
          : city,
    ),
  };
  const unexposed = choosePlannedActionWithTrace(state);
  expect(unexposed.plans.counterattack).toBeNull();
  state = dispatchUnits(state, 'exposed', 'sink', 'player');
  const result = choosePlannedActionWithTrace(state);

  expect(result.action).toMatchObject({ sourceId: 'raider', targetId: 'exposed' });
  expect(result.plans.main?.id).toBe(first.plans.main?.id);
  expect(result.plans.counterattack).toMatchObject({
    kind: 'limited-counterattack',
    phase: 'execute',
    resourceIds: ['raider'],
  });
  expect(isFactionPlans(result.plans)).toBe(true);
  const committed = applyAiAction(
    { ...state, aiPlans: { enemy: result.plans } },
    result.action!,
    'enemy',
  );
  const waiting = choosePlannedActionWithTrace(committed);
  expect(waiting.plans.counterattack?.id).toBe(result.plans.counterattack?.id);
  expect(waiting.action).toBeNull();
  const timeout = choosePlannedActionWithTrace({
    ...committed,
    elapsedMs: result.plans.counterattack!.expiresAtMs,
  });
  expect(timeout.plans.counterattack).toMatchObject({ phase: 'cancel', reason: 'timeout' });
});

it.each([false, true])(
  'never executes rejected assembly through tactical fallback (existing plan %s)',
  (existing) => {
    const initial = assemblyBoard();
    const first = choosePlannedActionWithTrace(initial);
    const impossible = {
      ...initial,
      ...(existing ? { aiPlans: { enemy: first.plans } } : {}),
      territories: initial.territories.map((city) =>
        city.id === 'objective' ? { ...city, units: 1000 } : city,
      ),
    };
    const action = {
      type: 'ground' as const,
      kind: 'reinforce' as const,
      sourceId: 'base',
      targetId: 'staging',
      score: 100,
    };
    const preparation = {
      objectiveId: 'objective',
      stagingId: 'staging',
      resourceIds: ['staging', 'base'],
      order: action,
    };

    const result = decidePlans(
      impossible,
      'enemy',
      action,
      false,
      [action],
      preparation,
      { expired: () => false },
      1800,
    );

    expect(result.action).toBeNull();
  },
);
it.each(['returning', 'turnaround', 'ready'] as const)(
  'does not reserve an army for an empty %s aircraft',
  (phase) => {
    const original = createSimulation(
      [
        { id: 'army', owner: 'enemy', units: 90, x: 0, y: 0 },
        { id: 'objective', owner: 'player', units: 10, x: 100, y: 0 },
      ],
      { unitsPerSecond: 0 },
    );
    const first = choosePlannedActionWithTrace(original);
    const home = { ...original.territories[0], units: 1, cityType: 'airfield' as const };
    const plane = { ...createAircraft(home), phase, targetId: 'objective', cargo: 0 };
    const state = {
      ...original,
      aiPlans: { enemy: first.plans },
      territories: [home, { ...original.territories[1], units: 1000 }],
      aircraft: { army: plane },
    };

    const result = choosePlannedActionWithTrace(state);

    expect(result.plans.main).toMatchObject({ phase: 'cancel', reason: 'infeasible' });
  },
);
it('does no forecast work when the production budget is already expired', () => {
  resetForecastCalls();
  const result = choosePlannedActionWithTrace(assemblyBoard(), DEFAULT_AI, 'enemy', {
    budgetMs: 0,
    now: () => 0,
  });
  expect(result.action).toBeNull();
  expect(result.plans).toEqual({ main: null, counterattack: null });
  expect(forecastCallCount()).toBe(0);
  expect(result.trace.blockers.some((blocker) => blocker.reason === 'decision-budget')).toBe(true);
});

it('does not fabricate a capture plan when the assembled army cannot win', () => {
  const state = assemblyBoard();
  const impossible = {
    ...state,
    territories: state.territories.map((city) =>
      city.id === 'objective' ? { ...city, units: 1000 } : city,
    ),
  };
  expect(choosePlannedActionWithTrace(impossible).plans.main).toBeNull();
});

it('interrupts a persistent plan to relieve a known threatened city', () => {
  const original = createSimulation(
    [
      { id: 'army', owner: 'enemy', units: 80, x: 0, y: 0 },
      { id: 'home', owner: 'enemy', units: 5, x: 100, y: 0 },
      { id: 'objective', owner: 'neutral', units: 20, x: 0, y: 100 },
      { id: 'attacker', owner: 'player', units: 200, x: 200, y: 0 },
    ],
    { unitsPerSecond: 0 },
  );
  const first = choosePlannedActionWithTrace(original);
  expect(first.plans.main?.objectiveId).toBe('objective');
  const exposed = {
    ...original,
    territories: original.territories.map((city) =>
      city.id === 'attacker' ? { ...city, units: 35 } : city,
    ),
    aiPlans: { enemy: first.plans },
  };
  const threatened = dispatchUnits(exposed, 'attacker', 'home', 'player');

  const rescue = choosePlannedActionWithTrace(threatened);

  expect(rescue.action).toMatchObject({ type: 'ground', kind: 'reinforce', targetId: 'home' });
  expect(rescue.plans.main?.id).toBe(first.plans.main?.id);
  expect(rescue.plans.main?.expiresAtMs).toBe(first.plans.main?.expiresAtMs);
});
