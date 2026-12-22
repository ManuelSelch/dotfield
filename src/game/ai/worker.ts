import type { FactionPlans } from '@/game/ai/plans/domain/types';
import type { FactionId, SimulationState } from '@/game/types';

import { choosePlannedActionWithTrace, type AiAction } from './actions';
import { AI_DECISION_BUDGET_MS, type AiConfig } from './config';
import type { AiOrder } from './score';
import type { AiDecisionTrace } from './trace';

export interface AiWorkerRequest {
  readonly requestId: number;
  readonly state: SimulationState;
  readonly factionId: FactionId;
  readonly config: AiConfig;
  readonly measureWorkload?: true;
}

export interface AiWorkerResponse {
  readonly requestId: number;
  readonly factionId: FactionId;
  readonly action: AiAction | null;
  readonly trace: AiDecisionTrace;
  readonly plans: FactionPlans;
  readonly workload?: { timeOrigin: number; startedAt: number; endedAt: number };
  /** Compatibility for ground-only coordinators. New consumers execute action. */
  readonly order: AiOrder | null;
}

self.onmessage = (event: MessageEvent<AiWorkerRequest>) => {
  const { requestId, state, factionId, config, measureWorkload } = event.data;
  const startedAt = measureWorkload ? performance.now() : undefined;
  const { action, trace, plans } = choosePlannedActionWithTrace(state, config, factionId, {
    budgetMs: AI_DECISION_BUDGET_MS,
  });
  const workload =
    startedAt === undefined
      ? undefined
      : { timeOrigin: performance.timeOrigin, startedAt, endedAt: performance.now() };
  const order =
    action?.type === 'ground'
      ? {
          sourceId: action.sourceId,
          targetId: action.targetId,
          kind: action.kind,
          score: action.score,
        }
      : null;
  self.postMessage({
    requestId,
    factionId,
    action,
    trace,
    plans,
    order,
    ...(workload && { workload }),
  } satisfies AiWorkerResponse);
};
