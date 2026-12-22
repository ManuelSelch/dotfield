import { expect, it } from 'vitest';

import { applyAiAction, choosePlannedActionWithTrace } from '@/game/ai/actions';
import { resolveAiBehavior } from '@/game/ai/behaviors';
import { forecastBattle } from '@/game/ai/forecast';
import { dispatchUnits } from '@/game/dispatch';
import { createSimulation } from '@/game/state';

function siegeOpening(garrison: number) {
  return createSimulation([
    { id: 'home', owner: 'enemy', units: 1, x: 0, y: 440 },
    { id: 'rear', owner: 'enemy', units: 1, x: 140, y: 440 },
    { id: 'gun-site', owner: 'enemy', units: 50, x: 0, y: 30 },
    { id: 'assault', owner: 'enemy', units: 50, x: 100, y: 210 },
    { id: 'stronghold', owner: 'player', units: garrison, x: 100, y: 30 },
    { id: 'side-city', owner: 'neutral', units: 5, x: 300, y: 340 },
  ]);
}

it.each(['balanced', 'aggressive', 'defensive'] as const)(
  '%s builds before a side expansion and follows through on the capture artillery enables',
  (behavior) => {
    const state = siegeOpening(51);
    const config = resolveAiBehavior(behavior);

    const build = choosePlannedActionWithTrace(state, config);

    expect(build.action).toMatchObject({
      type: 'convert',
      cityType: 'artillery',
      cityId: 'gun-site',
    });
    expect(build.plans.main).toMatchObject({
      objectiveId: 'stronghold',
      stagingId: 'assault',
      resourceIds: ['assault'],
      phase: 'prepare',
    });
    const built = applyAiAction(state, build.action!, 'enemy');
    const prepared = forecastBattle(
      { ...built, aiPlans: { enemy: build.plans } },
      config.decisionIntervalMs,
    );

    const attack = choosePlannedActionWithTrace(prepared, config);

    expect(attack.action).toMatchObject({
      type: 'ground',
      sourceId: 'assault',
      targetId: 'stronghold',
    });
    expect(attack.plans.main?.id).toBe(build.plans.main?.id);
    const resolved = forecastBattle(applyAiAction(prepared, attack.action!, 'enemy'), 20_000);
    expect(resolved.territories.find((city) => city.id === 'stronghold')?.owner).toBe('enemy');
    expect(resolved.territories.find((city) => city.id === 'side-city')?.owner).toBe('neutral');
  },
);

it('expands rather than building when bombardment cannot enable a capture', () => {
  const result = choosePlannedActionWithTrace(siegeOpening(300));

  expect(result.action).toMatchObject({ type: 'ground', kind: 'expand', targetId: 'side-city' });
});

it('attacks an already capturable stronghold without paying for a gun', () => {
  const result = choosePlannedActionWithTrace(siegeOpening(10));

  expect(result.action).toMatchObject({ type: 'ground', kind: 'attack', targetId: 'stronghold' });
});

it('follows a ready plan instead of diverting its army to a siege', () => {
  const state = siegeOpening(55);
  const opening = choosePlannedActionWithTrace(siegeOpening(300));
  const committed = { ...state, aiPlans: { enemy: opening.plans } };

  const result = choosePlannedActionWithTrace(committed);

  expect(result.action).toMatchObject({ type: 'ground', kind: 'expand', targetId: 'side-city' });
  expect(result.plans.main?.id).toBe(opening.plans.main?.id);
});

it('does not convert a build site targeted by a known attack', () => {
  const state = dispatchUnits(siegeOpening(55), 'stronghold', 'gun-site', 'player');

  const result = choosePlannedActionWithTrace(state);

  expect(result.action).not.toMatchObject({ type: 'convert', cityType: 'artillery' });
  expect(result.plans.main?.objectiveId).not.toBe('stronghold');
});
