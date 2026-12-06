import type { AiConfig } from './ai/config';
import { advanceAi, type AiConfigurations } from './ai/tick';
import type { GameEventSink } from './events';
import { evaluateRound } from './outcome';
import { SIMULATION_STEP_MS } from './settings';
import type { SimulationState } from './types';
import { advanceWorldStep } from './world-step';
export { evaluateRound } from './outcome';

export function advanceRound(
  state: SimulationState,
  elapsedMs: number,
  ai: AiConfig | AiConfigurations | null = null,
  emit?: GameEventSink,
): SimulationState {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0)
    throw new RangeError('Elapsed time must be finite and non-negative.');
  let next = evaluateRound(state);
  // Stop at the winning step, even when a delayed frame spans multiple arrivals.
  for (let remaining = elapsedMs; remaining > 0 && next.roundStatus === 'playing';) {
    const step = Math.min(remaining, SIMULATION_STEP_MS);
    next = evaluateRound(advanceWorldStep(next, step, undefined, emit));
    if (ai) next = advanceAi(next, ai, emit);
    remaining -= step;
  }
  return next;
}
