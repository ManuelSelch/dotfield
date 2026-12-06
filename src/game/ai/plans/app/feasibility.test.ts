import { expect, it } from 'vitest';

import { BASE_FACTION_RULES } from '@/game/rules';
import { createSimulation } from '@/game/state';

import { feasiblePreparation } from './feasibility';

it('spaces donor commands by the real decision interval against a growing objective', () => {
  const state = createSimulation(
    [
      { id: 'staging', owner: 'enemy', units: 50, x: 180, y: 300 },
      { id: 'west', owner: 'enemy', units: 50, x: 60, y: 420 },
      { id: 'east', owner: 'enemy', units: 50, x: 300, y: 420 },
      { id: 'objective', owner: 'player', units: 90, x: 180, y: 160 },
    ],
    {
      factions: {
        enemy: { ...BASE_FACTION_RULES, unitsPerSecond: 0 },
        player: { ...BASE_FACTION_RULES, unitsPerSecond: 1.25 },
      },
    },
  );
  const preparation = {
    objectiveId: 'objective',
    stagingId: 'staging',
    resourceIds: ['staging', 'west', 'east'],
    order: { sourceId: 'west', targetId: 'staging', kind: 'reinforce' as const, score: 50 },
  };
  const budget = { expired: () => false };

  expect(feasiblePreparation(state, preparation, 'enemy', budget, 1800)).toBe(true);
  expect(feasiblePreparation(state, preparation, 'enemy', budget, 20_000)).toBe(false);
});
