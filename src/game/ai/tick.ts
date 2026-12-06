import type { GameEventSink } from '@/game/events';
import { recordCommand } from '@/game/record-command';
import type { FactionId, SimulationState } from '@/game/types';
import { compareCodeUnits } from '@/shared/domain/compare-code-units';

import { applyAiAction, choosePlannedActionWithTrace } from './actions';
import type { AiConfig } from './config';
import { planTransitions } from './plans/domain/transitions';

export type AiConfigurations = Readonly<Partial<Record<FactionId, AiConfig>>>;
const isConfig = (value: AiConfig | AiConfigurations): value is AiConfig =>
  'decisionIntervalMs' in value;

export function advanceAi(
  state: SimulationState,
  input: AiConfig | AiConfigurations,
  emit?: GameEventSink,
): SimulationState {
  if (state.roundStatus !== 'playing') return state;
  const configs: AiConfigurations = isConfig(input) ? { enemy: input } : input;
  let next = state;
  for (const factionId of Object.keys(configs).sort(compareCodeUnits)) {
    const config = configs[factionId];
    if (!config || !next.rules.factions[factionId]) continue;
    if (
      !Number.isFinite(config.decisionIntervalMs) ||
      config.decisionIntervalMs <= 0 ||
      !Number.isFinite(config.initialDelayMs) ||
      config.initialDelayMs < 0
    )
      throw new RangeError('AI decision interval must be positive and initial delay non-negative.');

    const deadline = next.aiDecisionDeadlines[factionId] ?? config.initialDelayMs;
    if (next.elapsedMs < deadline) {
      if (next.aiDecisionDeadlines[factionId] !== deadline)
        next = {
          ...next,
          aiDecisionDeadlines: { ...next.aiDecisionDeadlines, [factionId]: deadline },
          ...(factionId === 'enemy' ? { aiNextDecisionMs: deadline } : {}),
        };
      continue;
    }
    const nextDeadline = next.elapsedMs + config.decisionIntervalMs;
    next = {
      ...next,
      aiDecisionDeadlines: { ...next.aiDecisionDeadlines, [factionId]: nextDeadline },
      ...(factionId === 'enemy' ? { aiNextDecisionMs: nextDeadline } : {}),
    };
    const { action, plans, trace } = choosePlannedActionWithTrace(next, config, factionId);
    for (const event of planTransitions(
      next.aiPlans?.[factionId],
      plans,
      next.elapsedMs,
      factionId,
    ))
      emit?.(event);
    next = { ...next, aiPlans: { ...next.aiPlans, [factionId]: plans } };
    const decisionId = `sync-${factionId}-${next.elapsedMs}`;
    emit?.({
      atMs: next.elapsedMs,
      kind: 'ai-decision',
      origin: 'ai',
      factionId,
      data: {
        decisionId,
        evaluatedAtMs: next.elapsedMs,
        action,
        rationale: {
          viableCount: trace.viableCount,
          blockedCount: trace.blockedCount,
          blockers: trace.blockers.map(({ reason, count, scope }) => ({ reason, count, scope })),
          alternativesOmitted: true,
        },
        controller: 'utility-sync',
      },
    });
    if (action) {
      const before = next;
      next = applyAiAction(next, action, factionId);
      if (emit) recordCommand(before, next, action, factionId, 'ai', decisionId, emit, decisionId);
    }
  }
  return next;
}
