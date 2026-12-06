import { test as base } from '@playwright/test';

import { AssaultPlansDriver } from './driver/assault-plans-driver';

const test = base.extend<{ enemy: AssaultPlansDriver }>({
  enemy: async ({ page }, provide) => {
    await provide(new AssaultPlansDriver(page));
  },
});
test.use({ viewport: { width: 430, height: 932 }, hasTouch: true });
test('real worker retains an assault through preparation, paused reload, capture and securing', async ({
  enemy,
}) => {
  test.setTimeout(90_000);
  await enemy.openPreparation();
  await enemy.shouldShowPreparation();
  await enemy.shouldKeepPlanAcrossPauseReload();
  await enemy.shouldCaptureWithSamePlan();
});
test('real worker rebuilds a spent assault, retains it across reload and captures its objective', async ({
  enemy,
}) => {
  test.setTimeout(90_000);
  await enemy.openSpentAssault();
  await enemy.shouldKeepPlanAcrossPauseReload();
  await enemy.shouldCaptureWithSamePlan();
});
test('real worker expands independently without redirecting the main assault', async ({
  enemy,
}) => {
  await enemy.openIndependentExpansion();
  await enemy.shouldExpandWithoutRedirectingMainArmy();
});
test('real worker attacks an exposed flank without redirecting the main assault', async ({
  enemy,
}) => {
  await enemy.openExposedFlank();
  await enemy.shouldCounterattackWithoutStealingMainArmy();
});
