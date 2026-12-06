import type { GameEvent } from '@/game/events';

import type { FactionPlans } from './types';

/** Only meaningful changes, never one repeated plan dump per decision. */
export function planTransitions(
  before: FactionPlans | undefined,
  after: FactionPlans,
  atMs: number,
  factionId: string,
): GameEvent[] {
  return (['main', 'counterattack'] as const).flatMap((slot): GameEvent[] => {
    const previous = before?.[slot],
      plan = after[slot];
    if (
      !plan ||
      (previous?.id === plan.id &&
        previous?.phase === plan.phase &&
        previous?.reason === plan.reason)
    )
      return [];
    return [
      {
        atMs,
        kind: 'ai-plan',
        origin: 'ai',
        factionId,
        data: {
          slot,
          id: plan.id,
          kind: plan.kind,
          phase: plan.phase,
          objectiveId: plan.objectiveId,
          resourceIds: plan.resourceIds,
          reason: plan.reason,
        },
      },
    ];
  });
}
