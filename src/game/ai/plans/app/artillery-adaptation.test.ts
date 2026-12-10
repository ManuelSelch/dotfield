import { expect, it } from 'vitest';

import { applyAiAction, choosePlannedActionWithTrace } from '@/game/ai/actions';
import { resolveAiBehavior } from '@/game/ai/behaviors';
import { forecastBattle, forecastCallCount, resetForecastCalls } from '@/game/ai/forecast';
import type { AssaultPlan } from '@/game/ai/plans/domain/types';
import { dispatchUnits } from '@/game/dispatch';
import { artilleryTarget } from '@/game/features/artillery';
import { CITY_CONVERSION_COST } from '@/game/settings';
import { createSimulation } from '@/game/state';
import { createTerrain } from '@/game/terrain/terrain';
import type { SimulationState, Territory } from '@/game/types';

type ArtilleryPosition =
  | 'unrelated-attack'
  | 'unrelated-expansion'
  | 'waiting-main-plan'
  | 'ready-main-plan'
  | 'emergency-defense'
  | 'urgent-relay'
  | 'capture-bombarding-gun'
  | 'main-reserves-build-site'
  | 'counterattack-reserves-build-site'
  | 'unaffordable'
  | 'insufficient-producers'
  | 'build-site-under-attack'
  | 'gun-not-bombarding-faction'
  | 'gun-outside-counterbattery-range'
  | 'gun-screened-by-closer-hostile'
  | 'counterbattery-cannot-damage-gun';

function artilleryPosition(position: ArtilleryPosition): SimulationState {
  const territories: Territory[] = [
    { id: 'home', owner: 'enemy', units: 1, x: 0, y: 450 },
    { id: 'reserve', owner: 'enemy', units: 1, x: -100, y: 450 },
    { id: 'build-site', owner: 'enemy', units: 80, x: 0, y: 0 },
    { id: 'raider', owner: 'enemy', units: 50, x: 400, y: 400 },
    { id: 'unrelated-target', owner: 'player', units: 5, x: 500, y: 400 },
    { id: 'hostile-gun', owner: 'player', units: 500, x: 100, y: 0, cityType: 'artillery' },
  ];
  const site = territories[2];
  const gun = territories[5];
  if (position === 'unrelated-expansion') territories[4] = { ...territories[4], owner: 'neutral' };
  if (position === 'unaffordable')
    territories[2] = { ...site, units: CITY_CONVERSION_COST.artillery };
  if (position === 'insufficient-producers') territories.splice(1, 1);
  if (position === 'insufficient-producers')
    territories[0] = { ...territories[0], cityType: 'defender' };
  if (position === 'capture-bombarding-gun') territories[5] = { ...gun, units: 10 };
  if (position === 'gun-not-bombarding-faction')
    territories.push({ id: 'other-victim', owner: 'enemy-2', units: 1000, x: 110, y: 0 });
  if (position === 'gun-outside-counterbattery-range') {
    territories[2] = { ...site, x: -100 };
    territories.push({ id: 'exposed-producer', owner: 'enemy', units: 1, x: 100, y: 50 });
  }
  if (position === 'gun-screened-by-closer-hostile')
    territories.push({ id: 'closer-hostile', owner: 'player', units: 1000, x: 20, y: 0 });
  if (position === 'counterbattery-cannot-damage-gun') {
    territories[5] = { ...gun, units: 1 };
    territories.push({ id: 'committed-attacker', owner: 'enemy', units: 1000, x: 100, y: 1 });
  }
  if (position === 'emergency-defense')
    territories.push(
      { id: 'threatened-city', owner: 'enemy', units: 3, x: 400, y: 300 },
      { id: 'attacker', owner: 'player', units: 40, x: 400, y: 200 },
    );
  const relay = position === 'urgent-relay';
  if (relay) territories[4] = { ...territories[4], id: 'relay' };
  let state = createSimulation(
    territories,
    { unitsPerSecond: 0 },
    undefined,
    undefined,
    relay ? { cityId: 'relay', activateAtMs: 0, targetMs: 180_000 } : undefined,
  );
  if (position === 'emergency-defense')
    state = dispatchUnits(state, 'attacker', 'threatened-city', 'player');
  if (position === 'build-site-under-attack')
    state = dispatchUnits(state, 'hostile-gun', 'build-site', 'player');
  if (position === 'counterbattery-cannot-damage-gun')
    state = dispatchUnits(state, 'committed-attacker', 'hostile-gun', 'enemy');
  if (
    position === 'waiting-main-plan' ||
    position === 'ready-main-plan' ||
    position === 'main-reserves-build-site' ||
    position === 'counterattack-reserves-build-site'
  ) {
    const reserved = position.endsWith('reserves-build-site');
    const counter = position === 'counterattack-reserves-build-site';
    const plan: AssaultPlan = {
      id: 'existing-plan',
      kind: counter ? 'limited-counterattack' : 'capture-hold',
      phase: 'execute',
      objectiveId: reserved ? 'hostile-gun' : 'unrelated-target',
      stagingId: reserved ? 'build-site' : 'raider',
      resourceIds: [reserved ? 'build-site' : 'raider'],
      createdAtMs: 0,
      updatedAtMs: 0,
      expiresAtMs: counter ? 15_000 : 90_000,
      secureSinceMs: null,
      reason: null,
    };
    state = {
      ...state,
      aiPlans: { enemy: { main: counter ? null : plan, counterattack: counter ? plan : null } },
    };
    if (position === 'waiting-main-plan')
      state = dispatchUnits(state, 'raider', 'unrelated-target', 'enemy');
  }
  return state;
}

it.each(['balanced', 'aggressive', 'defensive'] as const)(
  '%s counters active bombardment before an unrelated attack or expansion',
  (behavior) => {
    for (const position of ['unrelated-attack', 'unrelated-expansion'] as const) {
      const state = artilleryPosition(position);
      const site = state.territories.find((city) => city.id === 'build-site')!;
      const gun = state.territories.find((city) => city.id === 'hostile-gun')!;
      expect(artilleryTarget(state, gun)?.owner).toBe('enemy');

      const result = choosePlannedActionWithTrace(state, resolveAiBehavior(behavior));

      expect(result.action).toMatchObject({
        type: 'convert',
        cityId: 'build-site',
        cityType: 'artillery',
      });
      const built = applyAiAction(state, result.action!, 'enemy');
      expect(built.territories.find((city) => city.id === site.id)).toMatchObject({
        owner: 'enemy',
        cityType: 'artillery',
        units: site.units - CITY_CONVERSION_COST.artillery,
      });
      const baseline = forecastBattle(state, 10_000);
      const counterbattery = forecastBattle(built, 10_000);
      expect(counterbattery.territories.find((city) => city.id === gun.id)?.units).toBeLessThan(
        baseline.territories.find((city) => city.id === gun.id)!.units,
      );
      expect(counterbattery.territories.find((city) => city.id === site.id)?.owner).toBe('enemy');
      expect(site.cityType).toBe('production');
    }
  },
);

it('uses the same bounded counter-artillery policy for another enemy faction', () => {
  const opening = artilleryPosition('unrelated-attack');
  const state = createSimulation(
    opening.territories.map((city) =>
      city.owner === 'enemy' ? { ...city, owner: 'enemy-2' } : city,
    ),
    { unitsPerSecond: 0 },
  );
  resetForecastCalls();

  const result = choosePlannedActionWithTrace(state, resolveAiBehavior('balanced'), 'enemy-2', {
    budgetMs: 120,
    now: forecastCallCount,
  });

  expect(result.action).toMatchObject({
    type: 'convert',
    cityId: 'build-site',
    cityType: 'artillery',
  });
  expect(forecastCallCount()).toBeLessThanOrEqual(120);
});

it('does not perform a counterbattery forecast after the decision budget expires', () => {
  const state = artilleryPosition('unrelated-attack');
  const snapshot = structuredClone(state);
  resetForecastCalls();

  const result = choosePlannedActionWithTrace(state, resolveAiBehavior('balanced'), 'enemy', {
    budgetMs: 0,
    now: () => 0,
  });

  expect(result.action).toBeNull();
  expect(result.trace.blockers).toContainEqual(
    expect.objectContaining({ reason: 'decision-budget' }),
  );
  expect(forecastCallCount()).toBe(0);
  expect(state).toEqual(snapshot);
});

it('builds counter-artillery without redirecting an unrelated waiting main plan', () => {
  const state = artilleryPosition('waiting-main-plan');
  const main = state.aiPlans!.enemy.main!;

  const result = choosePlannedActionWithTrace(state);

  expect(result.action).toMatchObject({
    type: 'convert',
    cityId: 'build-site',
    cityType: 'artillery',
  });
  expect(result.plans.main).toMatchObject({
    id: main.id,
    phase: main.phase,
    objectiveId: main.objectiveId,
    stagingId: main.stagingId,
    resourceIds: main.resourceIds,
    createdAtMs: main.createdAtMs,
    expiresAtMs: main.expiresAtMs,
  });
  expect(result.plans.counterattack).toEqual(state.aiPlans!.enemy.counterattack);
});

it('keeps a ready main-plan attack ahead of counter-artillery construction', () => {
  const state = artilleryPosition('ready-main-plan');
  const main = state.aiPlans!.enemy.main!;

  const result = choosePlannedActionWithTrace(state);

  expect(result.action).toMatchObject({
    type: 'ground',
    kind: 'attack',
    sourceId: main.stagingId,
    targetId: main.objectiveId,
  });
  expect(result.plans.main).toMatchObject({ id: main.id, expiresAtMs: main.expiresAtMs });
});

it.each([
  ['emergency-defense', 'reinforce', 'threatened-city'],
  ['urgent-relay', 'attack', 'relay'],
  ['capture-bombarding-gun', 'attack', 'hostile-gun'],
] as const)('keeps %s ahead of counter-artillery construction', (position, kind, targetId) => {
  const state = artilleryPosition(position);

  const result = choosePlannedActionWithTrace(state);

  expect(result.action).toMatchObject({ type: 'ground', kind, targetId });
});

it.each(['construction', 'gun-capture'] as const)(
  'keeps urgent flights ahead of counterbattery %s',
  (response) => {
    for (const urgent of ['defense', 'relay'] as const) {
      const opening = artilleryPosition(
        response === 'gun-capture' ? 'capture-bombarding-gun' : 'unrelated-attack',
      );
      const territories: Territory[] = [
        ...opening.territories.map((city) =>
          city.id === 'raider'
            ? { ...city, x: 0 }
            : city.id === 'unrelated-target' && urgent === 'relay'
              ? { ...city, id: 'relay' }
              : city,
        ),
        { id: 'airfield', owner: 'enemy', units: 90, x: 0, y: 300, cityType: 'airfield' },
        { id: 'extra-producer', owner: 'enemy', units: 1, x: -100, y: 300 },
      ];
      if (urgent === 'defense')
        territories.push(
          { id: 'threatened-city', owner: 'enemy', units: 3, x: 400, y: 300 },
          { id: 'attacker', owner: 'player', units: 40, x: 400, y: 0 },
        );
      const terrain = createTerrain({
        bounds: { minX: -150, minY: -100, maxX: 600, maxY: 600 },
        crossings: [],
        barriers: [
          {
            id: 'ridge',
            kind: 'mountain',
            bounds: { minX: 200, minY: -100, maxX: 230, maxY: 600 },
          },
        ],
      });
      let state = createSimulation(
        territories,
        { unitsPerSecond: 0 },
        undefined,
        terrain,
        urgent === 'relay' ? { cityId: 'relay', activateAtMs: 0, targetMs: 180_000 } : undefined,
      );
      state = {
        ...state,
        aircraft: { ...state.aircraft, airfield: { ...state.aircraft!.airfield, phase: 'ready' } },
      };
      if (urgent === 'defense')
        state = dispatchUnits(state, 'attacker', 'threatened-city', 'player');

      const result = choosePlannedActionWithTrace(state);

      expect(result.action).toMatchObject({
        type: 'airlift',
        sourceId: 'airfield',
        targetId: urgent === 'defense' ? 'threatened-city' : 'relay',
        kind: urgent === 'defense' ? 'reinforce' : 'attack',
      });
      const delivered = forecastBattle(applyAiAction(state, result.action!, 'enemy'), 15_000);
      expect(
        delivered.territories.find(
          (city) => city.id === (urgent === 'defense' ? 'threatened-city' : 'relay'),
        )?.owner,
      ).toBe('enemy');
    }
  },
);

it.each(['main-reserves-build-site', 'counterattack-reserves-build-site'] as const)(
  'does not spend a committed build site when %s',
  (position) => {
    const state = artilleryPosition(position);
    const slot = position === 'main-reserves-build-site' ? 'main' : 'counterattack';
    expect(state.aiPlans!.enemy[slot]?.resourceIds).toContain('build-site');

    const result = choosePlannedActionWithTrace(state);

    expect(result.action).not.toMatchObject({ type: 'convert', cityId: 'build-site' });
    const next = result.action ? applyAiAction(state, result.action, 'enemy') : state;
    expect(next.territories.find((city) => city.id === 'build-site')?.cityType).toBe('production');
  },
);

it.each([
  'unaffordable',
  'insufficient-producers',
  'build-site-under-attack',
  'gun-not-bombarding-faction',
  'gun-outside-counterbattery-range',
  'gun-screened-by-closer-hostile',
  'counterbattery-cannot-damage-gun',
] as const)(
  'preserves the unrelated attack when counter-artillery is ineligible: %s',
  (position) => {
    const state = artilleryPosition(position);

    const result = choosePlannedActionWithTrace(state);

    expect(result.action).toMatchObject({
      type: 'ground',
      kind: 'attack',
      sourceId: 'raider',
      targetId: 'unrelated-target',
    });
  },
);
