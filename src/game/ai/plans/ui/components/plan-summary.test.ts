import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import type { FactionPlans } from '@/game/ai/plans/domain/types';

import { PlanSummary } from './plan-summary';

it('shows actual plan objective, phase and contributors without fabricating a waiting counterattack', () => {
  const plans: FactionPlans = {
    main: {
      id: 'main',
      kind: 'capture-hold',
      phase: 'prepare',
      objectiveId: 'relay',
      stagingId: 'base',
      resourceIds: ['base'],
      createdAtMs: 0,
      updatedAtMs: 0,
      expiresAtMs: 90_000,
      secureSinceMs: null,
      reason: null,
    },
    counterattack: null,
  };
  const html = renderToStaticMarkup(
    createElement(PlanSummary, {
      plans,
      numbers: new Map([['base', 3]]),
      relayCityId: 'relay',
      onHighlight: () => {},
    }),
  );

  expect(html).toContain('Preparing');
  expect(html).toContain('Capture and hold Relay');
  expect(html).toContain('Cities 3');
  expect(html).not.toContain('Limited counterattack');
  expect(
    renderToStaticMarkup(
      createElement(PlanSummary, { plans: undefined, numbers: new Map(), onHighlight: () => {} }),
    ),
  ).toBe('');
});
