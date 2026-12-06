import { expect, it } from 'vitest';

import { createSimulation } from '@/game/state';
import type { SimulationState, Territory } from '@/game/types';
import { advanceWorldStep } from '@/game/world-step';

import { applyAiAction, choosePlannedActionWithTrace } from './actions';
import openings from './fixtures/river-openings.json';
import { forecastCallCount, resetForecastCalls } from './forecast';
import { isFactionPlans } from './plans/domain/validation';

// Exact opening maps/rules from the two December 6 exports. This exercises a
// passive-player opening, not a reconstruction of unrecorded historical traffic.
it.each(openings.map((opening, index) => ({ opening, index })))(
  'expands on recorded river opening $index with a bounded forecast budget',
  ({ opening }) => {
    let state: SimulationState = {
      ...createSimulation(
        opening.territories as Territory[],
        opening.rules,
        opening.river,
        undefined,
        opening.relay,
      ),
      homeCityIds: opening.homeCityIds,
    };
    const config = opening.ai.enemy;
    let nextDecisionMs = config.initialDelayMs;
    let commands = 0;

    while (state.elapsedMs < 45_000 && state.roundStatus === 'playing') {
      if (state.elapsedMs >= nextDecisionMs) {
        resetForecastCalls();
        const result = choosePlannedActionWithTrace(state, config, 'enemy', {
          budgetMs: 120,
          now: forecastCallCount,
        });
        expect(
          isFactionPlans(
            result.plans,
            new Set(state.territories.map((city) => city.id)),
            state.elapsedMs,
          ),
        ).toBe(true);
        state = { ...state, aiPlans: { enemy: result.plans } };
        if (result.action) {
          const commanded = applyAiAction(state, result.action, 'enemy');
          expect(commanded).not.toBe(state);
          state = commanded;
          commands++;
        }
        nextDecisionMs += config.decisionIntervalMs;
      }
      state = advanceWorldStep(state, 50);
    }

    expect(commands).toBeGreaterThanOrEqual(10);
    expect(
      state.territories.filter((city) => city.owner === 'enemy').length,
    ).toBeGreaterThanOrEqual(10);
    expect(state.territories.find((city) => city.id === opening.relay.cityId)?.owner).toBe('enemy');
  },
);
