import { expect, it } from 'vitest';

import { applyAiAction, choosePlannedActionWithTrace } from '@/game/ai/actions';
import { DEFAULT_AI } from '@/game/ai/config';
import { forecastBattle } from '@/game/ai/forecast';
import { decidePlans } from '@/game/ai/plans/app/decision';
import type { AssaultPlan } from '@/game/ai/plans/domain/types';
import { dispatchUnits } from '@/game/dispatch';
import { createSimulation } from '@/game/state';
import type { SimulationState } from '@/game/types';

function failedAssault(): SimulationState {
  const state = createSimulation(
    [
      { id: 'staging', owner: 'enemy', units: 20, x: 0, y: 0 },
      { id: 'rear', owner: 'enemy', units: 80, x: -80, y: 0 },
      { id: 'reserve', owner: 'enemy', units: 80, x: -100, y: 50 },
      { id: 'objective', owner: 'player', units: 100, x: 100, y: 0 },
    ],
    { unitsPerSecond: 0 },
  );
  const main: AssaultPlan = {
    id: 'failed-assault',
    kind: 'capture-hold',
    phase: 'execute',
    objectiveId: 'objective',
    stagingId: 'staging',
    resourceIds: ['staging'],
    createdAtMs: 0,
    updatedAtMs: 0,
    expiresAtMs: 90_000,
    secureSinceMs: null,
    reason: null,
  };
  return { ...state, aiPlans: { enemy: { main, counterattack: null } } };
}

it('rebuilds a spent direct assault with real rear supplies without resetting its identity or deadline', () => {
  const state = failedAssault();

  const result = choosePlannedActionWithTrace(state);

  expect(result.action).toMatchObject({ kind: 'reinforce', targetId: 'staging' });
  expect(result.plans.main).toMatchObject({
    id: 'failed-assault',
    phase: 'prepare',
    objectiveId: 'objective',
    stagingId: 'staging',
    createdAtMs: 0,
    expiresAtMs: 90_000,
  });
  expect(result.plans.main!.resourceIds).toContain(
    result.action!.type === 'ground' && result.action!.sourceId,
  );
  expect(state.aiPlans!.enemy.main!.resourceIds).toEqual(['staging']);

  let next = state;
  for (let turn = 0; turn < 30; turn++) {
    const decision = choosePlannedActionWithTrace(next);
    next = { ...next, aiPlans: { enemy: decision.plans } };
    if (decision.action) next = applyAiAction(next, decision.action, 'enemy');
    next = forecastBattle(next, DEFAULT_AI.decisionIntervalMs);
    if (next.territories.find((city) => city.id === 'objective')?.owner === 'enemy') break;
  }

  expect(next.territories.find((city) => city.id === 'objective')?.owner).toBe('enemy');
});

it('does not refresh an idle plan on incomplete evaluations and releases it after fifteen seconds', () => {
  let state = failedAssault();
  for (const elapsedMs of [1000, 5000, 10_000]) {
    state = { ...state, elapsedMs };
    const result = decidePlans(
      state,
      'enemy',
      null,
      false,
      [],
      undefined,
      { expired: () => false },
      1800,
      false,
    );
    expect(result.plans.main).toMatchObject({ phase: 'execute', updatedAtMs: 0 });
    state = { ...state, aiPlans: { enemy: result.plans } };
  }

  const result = choosePlannedActionWithTrace(
    { ...state, elapsedMs: 15_000 },
    DEFAULT_AI,
    'enemy',
    { budgetMs: 0, now: () => 0 },
  );

  expect(result.plans.main).toMatchObject({
    phase: 'cancel',
    reason: 'timeout',
    expiresAtMs: 90_000,
  });
});

it.each(['supplies', 'attack'])('does not mistake pending %s for inactivity', (delivery) => {
  const state = failedAssault();
  const committed =
    delivery === 'supplies'
      ? dispatchUnits(state, 'rear', 'staging', 'enemy')
      : dispatchUnits(state, 'staging', 'objective', 'enemy');
  const main = { ...state.aiPlans!.enemy.main!, resourceIds: ['staging', 'rear'] };
  const pending = {
    ...committed,
    elapsedMs: 20_000,
    aiPlans: { enemy: { main, counterattack: null } },
  };

  const result = choosePlannedActionWithTrace(pending, DEFAULT_AI, 'enemy', {
    budgetMs: 0,
    now: () => 0,
  });

  expect(result.plans.main).toMatchObject({ phase: 'execute', updatedAtMs: 20_000, reason: null });

  const expired = choosePlannedActionWithTrace(
    { ...pending, elapsedMs: main.expiresAtMs },
    DEFAULT_AI,
    'enemy',
    { budgetMs: 0, now: () => 0 },
  );

  expect(expired.plans.main).toMatchObject({ phase: 'cancel', reason: 'timeout' });
});

it('never recruits a contributor reserved by an active counterattack', () => {
  const state = failedAssault();
  const main = state.aiPlans!.enemy.main!;
  const counterattack: AssaultPlan = {
    ...main,
    id: 'counter',
    kind: 'limited-counterattack',
    phase: 'prepare',
    objectiveId: 'decoy',
    stagingId: 'rear',
    resourceIds: ['rear'],
    expiresAtMs: 15_000,
  };
  const reserved = {
    ...state,
    territories: [
      ...state.territories,
      { ...state.territories[3], id: 'decoy', units: 1000, x: -300 },
    ],
    aiPlans: { enemy: { main, counterattack } },
  };

  const result = choosePlannedActionWithTrace(reserved);

  expect(result.plans.main?.resourceIds).not.toContain('rear');
  expect(result.action).not.toMatchObject({ sourceId: 'rear', targetId: 'staging' });
  expect(result.plans.main?.phase).not.toBe('prepare');
});
