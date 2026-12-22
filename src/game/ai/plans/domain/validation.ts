import {
  PLAN_DEFINITIONS,
  terminalPlan,
  type AssaultPlan,
  type FactionPlans,
} from '@/game/ai/plans/domain/types';

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const time = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const id = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 200;

function validPlan(value: unknown, kind: AssaultPlan['kind']): value is AssaultPlan {
  if (!record(value) || value.kind !== kind) return false;
  const definition = PLAN_DEFINITIONS[kind];
  const keys = [
    'id',
    'kind',
    'phase',
    'objectiveId',
    'stagingId',
    'resourceIds',
    'createdAtMs',
    'updatedAtMs',
    'expiresAtMs',
    'secureSinceMs',
    'reason',
  ];
  if (
    Object.keys(value).some((key) => !keys.includes(key)) ||
    !id(value.id) ||
    !id(value.objectiveId) ||
    !id(value.stagingId) ||
    typeof value.phase !== 'string' ||
    !['prepare', 'execute', 'secure', 'finish', 'cancel'].includes(value.phase) ||
    !Array.isArray(value.resourceIds) ||
    value.resourceIds.length === 0 ||
    value.resourceIds.length > definition.maxResources ||
    !value.resourceIds.every(id) ||
    new Set(value.resourceIds).size !== value.resourceIds.length ||
    !value.resourceIds.includes(value.stagingId) ||
    !time(value.createdAtMs) ||
    !time(value.updatedAtMs) ||
    !time(value.expiresAtMs) ||
    value.updatedAtMs < value.createdAtMs ||
    value.expiresAtMs <= value.createdAtMs ||
    value.expiresAtMs - value.createdAtMs > definition.maxDurationMs ||
    !(
      value.secureSinceMs === null ||
      (time(value.secureSinceMs) &&
        value.secureSinceMs >= value.createdAtMs &&
        value.secureSinceMs <= value.updatedAtMs)
    ) ||
    ![null, 'timeout', 'resources-lost', 'infeasible', 'objective-lost'].some(
      (reason) => reason === value.reason,
    )
  )
    return false;
  if (value.phase === 'cancel' ? value.reason === null : value.reason !== null) return false;
  if ((value.phase === 'secure' || value.phase === 'finish') && value.secureSinceMs === null)
    return false;
  return !value.resourceIds.includes(value.objectiveId);
}

/** Validate untrusted saved/worker data. Optional city IDs reject dangling references. */
export function isFactionPlans(
  value: unknown,
  cityIds?: ReadonlySet<string>,
  atMs?: number,
): value is FactionPlans {
  if (!record(value) || Object.keys(value).some((key) => key !== 'main' && key !== 'counterattack'))
    return false;
  if (!(
    value.main === null ||
    validPlan(value.main, 'capture-hold') ||
    validPlan(value.main, 'airfield-assault')
  ))
    return false;
  if (!(value.counterattack === null || validPlan(value.counterattack, 'limited-counterattack')))
    return false;
  const plans = [value.main, value.counterattack].filter(
    (plan): plan is AssaultPlan => plan !== null,
  );
  if (atMs !== undefined && (!time(atMs) || plans.some((plan) => plan.updatedAtMs > atMs)))
    return false;
  if (
    cityIds &&
    plans.some(
      (plan) =>
        !cityIds.has(plan.objectiveId) ||
        plan.resourceIds.some((resource) => !cityIds.has(resource)),
    )
  )
    return false;
  const main = value.main;
  if (
    main &&
    value.counterattack &&
    !terminalPlan(main) &&
    !terminalPlan(value.counterattack) &&
    (value.counterattack.objectiveId === main.objectiveId ||
      value.counterattack.resourceIds.some(
        (resource) => main.resourceIds.includes(resource) || resource === main.objectiveId,
      ) ||
      main.resourceIds.includes(value.counterattack.objectiveId))
  )
    return false;
  return true;
}
