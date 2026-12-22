export type PlanKind = 'capture-hold' | 'airfield-assault' | 'limited-counterattack';
export type PlanPhase = 'prepare' | 'execute' | 'secure' | 'finish' | 'cancel';

/** IDs name real cities, never virtual armies or promised future production. */
export interface AssaultPlan {
  readonly id: string;
  readonly kind: PlanKind;
  readonly phase: PlanPhase;
  readonly objectiveId: string;
  readonly stagingId: string;
  readonly resourceIds: readonly string[];
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
  readonly expiresAtMs: number;
  readonly secureSinceMs: number | null;
  readonly reason: 'timeout' | 'resources-lost' | 'infeasible' | 'objective-lost' | null;
}

export interface FactionPlans {
  readonly main: AssaultPlan | null;
  readonly counterattack: AssaultPlan | null;
}

/** A small policy registry, not a workflow engine. */
export interface PlanDefinition {
  readonly kind: PlanKind;
  readonly maxDurationMs: number;
  readonly maxResources: number;
  readonly secureMs: number;
}

export const PLAN_DEFINITIONS: Readonly<Record<PlanKind, PlanDefinition>> = {
  'capture-hold': { kind: 'capture-hold', maxDurationMs: 90_000, maxResources: 6, secureMs: 3_000 },
  'airfield-assault': {
    kind: 'airfield-assault',
    maxDurationMs: 60_000,
    maxResources: 2,
    secureMs: 3_000,
  },
  'limited-counterattack': {
    kind: 'limited-counterattack',
    maxDurationMs: 15_000,
    maxResources: 1,
    secureMs: 1_000,
  },
};

export const EMPTY_FACTION_PLANS: FactionPlans = { main: null, counterattack: null };
export const terminalPlan = (plan: AssaultPlan): boolean =>
  plan.phase === 'finish' || plan.phase === 'cancel';
