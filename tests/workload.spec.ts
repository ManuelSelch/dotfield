import { test } from '@playwright/test';

import { WorkloadDriver } from './driver/workload-driver';

test.use({ viewport: { width: 320, height: 568 }, hasTouch: true });

test('matches hide workload diagnostics by default', async ({ page }) => {
  const match = new WorkloadDriver(page);
  await match.openHome();
  await match.shouldHaveWorkloadSelected(false);

  await match.play();
  await match.shouldNotShowDiagnostics();
});

test('opt-in workload rates freeze on pause and start fresh on restart', async ({ page }) => {
  const match = new WorkloadDriver(page);
  await match.openHome();
  await match.toggleWorkload();
  await match.reloadHome();
  await match.shouldHaveWorkloadSelected(true);

  await match.play();
  await match.shouldShowDashesWithoutCaption();
  await match.shouldFitBetweenControls();

  await match.waitForSampleWindow();
  await match.shouldShowRates();

  await match.pause();
  await match.shouldFreezeWhilePaused();

  await match.restart();
  await match.shouldShowDashesWithoutCaption();

  await match.returnHome();
  await match.toggleWorkload();
  await match.play();
  await match.shouldNotShowDiagnostics();
});
