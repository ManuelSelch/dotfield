import type { GameEvent } from '@/game/events';

import type { AssaultPlan, FactionPlans } from './types';

/** Persist intent changes, not worker heartbeats that only refresh activity time. */
export function planIntentChanged(before: FactionPlans | undefined, after: FactionPlans): boolean {
  const intent = (plan: AssaultPlan | null | undefined) =>
    plan
      ? [
          plan.id,
          plan.kind,
          plan.phase,
          plan.objectiveId,
          plan.stagingId,
          plan.resourceIds,
          plan.createdAtMs,
          plan.expiresAtMs,
          plan.secureSinceMs,
          plan.reason,
        ]
      : null;
  return (['main', 'counterattack'] as const).some(
    (slot) => JSON.stringify(intent(before?.[slot])) !== JSON.stringify(intent(after[slot])),
  );
}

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
