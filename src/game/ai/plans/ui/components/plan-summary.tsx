import type { AssaultPlan, FactionPlans } from '@/game/ai/plans/domain/types';

interface Props {
  readonly plans: FactionPlans | undefined;
  readonly numbers: ReadonlyMap<string, number>;
  readonly relayCityId?: string;
  readonly onHighlight: (ids: readonly string[]) => void;
}
const PHASES = {
  prepare: 'Preparing',
  execute: 'Executing',
  secure: 'Securing',
  finish: 'Complete',
  cancel: 'Abandoned',
} as const;

export function PlanSummary({ plans, numbers, relayCityId, onHighlight }: Props) {
  if (!plans?.main && !plans?.counterattack) return null;
  const render = (plan: AssaultPlan, label: string) => (
    <div key={plan.id} className="mt-2 border-t border-border pt-2" role="group" aria-label={label}>
      <div className="flex justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        <strong>{PHASES[plan.phase]}</strong>
      </div>
      <button
        type="button"
        className="my-1 min-h-11 w-full text-left text-sm"
        onClick={() => onHighlight([plan.objectiveId, ...plan.resourceIds])}
      >
        {plan.kind === 'limited-counterattack' ? 'Counterattack' : 'Capture and hold'}{' '}
        {plan.objectiveId === relayCityId
          ? 'Relay'
          : `city ${numbers.get(plan.objectiveId) ?? '?'}`}
      </button>
      <p className="m-0 text-xs text-muted">
        Cities {plan.resourceIds.map((id) => numbers.get(id) ?? '?').join(', ')}
      </p>
      {plan.reason && (
        <p className="mt-1 mb-0 text-xs text-muted">
          {
            (
              {
                timeout: 'Preparation deadline reached',
                'resources-lost': 'Staging city lost',
                infeasible: 'Assault no longer feasible',
                'objective-lost': 'Objective lost',
              } as const
            )[plan.reason]
          }
        </p>
      )}
    </div>
  );
  return (
    <section aria-label="Enemy plans" className="mb-3">
      {plans.main && render(plans.main, 'Main plan')}
      {plans.counterattack && render(plans.counterattack, 'Limited counterattack')}
    </section>
  );
}
