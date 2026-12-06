import { expect, it } from 'vitest';

import { planIntentChanged, planTransitions } from './transitions';
import type { AssaultPlan, FactionPlans } from './types';
import { isFactionPlans } from './validation';

const main: AssaultPlan = {
  id: 'main',
  kind: 'capture-hold',
  phase: 'prepare',
  objectiveId: 'target',
  stagingId: 'base',
  resourceIds: ['base'],
  createdAtMs: 0,
  updatedAtMs: 100,
  expiresAtMs: 90_000,
  secureSinceMs: null,
  reason: null,
};
const plans: FactionPlans = { main, counterattack: null };
it.each([
  { ...main, expiresAtMs: Infinity },
  { ...main, updatedAtMs: -1 },
  { ...main, createdAtMs: 1000 },
  { ...main, resourceIds: ['base', 'base'] },
  { ...main, resourceIds: ['missing'] },
  { ...main, phase: 'secure' },
  { ...main, phase: 'cancel', reason: null },
  { ...main, resourceIds: ['base', 'target'] },
  { ...main, objectiveId: 'missing' },
])('rejects malformed or dangling plan data: %j', (value) => {
  expect(
    isFactionPlans({ main: value, counterattack: null }, new Set(['base', 'target']), 100),
  ).toBe(false);
});
it('rejects conflicting active plans and future worker timestamps', () => {
  const counterattack = {
    ...main,
    id: 'counter',
    kind: 'limited-counterattack' as const,
    objectiveId: 'flank',
    expiresAtMs: 15_000,
  };
  expect(isFactionPlans({ main, counterattack })).toBe(false);
  expect(isFactionPlans(plans, new Set(['base', 'target']), 99)).toBe(false);
  expect(isFactionPlans(plans, new Set(['base', 'target']), 100)).toBe(true);
});
it('persists new, cleared and changed plan intent but not activity-only heartbeats', () => {
  expect(planIntentChanged(undefined, { main: null, counterattack: null })).toBe(false);
  expect(planIntentChanged(undefined, plans)).toBe(true);
  expect(planIntentChanged(plans, { ...plans, main: null })).toBe(true);
  expect(planIntentChanged(plans, { ...plans, main: { ...main, updatedAtMs: 200 } })).toBe(false);
  for (const change of [
    { phase: 'execute' as const },
    { resourceIds: ['base', 'donor'] },
    { objectiveId: 'other' },
    { expiresAtMs: 80_000 },
  ])
    expect(planIntentChanged(plans, { ...plans, main: { ...main, ...change } })).toBe(true);
});

it('logs plan identity/phase transitions rather than every updated timestamp', () => {
  expect(planTransitions(undefined, plans, 100, 'enemy')).toHaveLength(1);
  expect(
    planTransitions(plans, { ...plans, main: { ...main, updatedAtMs: 200 } }, 200, 'enemy'),
  ).toEqual([]);
  expect(
    planTransitions(
      plans,
      { ...plans, main: { ...main, phase: 'execute', updatedAtMs: 200 } },
      200,
      'enemy',
    ),
  ).toEqual([
    expect.objectContaining({
      kind: 'ai-plan',
      data: expect.objectContaining({ phase: 'execute' }),
    }),
  ]);
});
