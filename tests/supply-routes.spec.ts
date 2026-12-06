import { test as base } from '@playwright/test';

import { SupplyRoutesDriver } from './driver/supply-routes-driver';

const test = base.extend<{ supply: SupplyRoutesDriver }>({
  supply: async ({ page }, provide) => {
    await provide(new SupplyRoutesDriver(page));
  },
});
for (const viewport of [
  { width: 320, height: 480 },
  { width: 430, height: 932 },
  { width: 1280, height: 720 },
])
  test.describe(`touch supply routes ${viewport.width}`, () => {
    test.use({ viewport, hasTouch: true });
    test('create, cancel and remove routes in the unchanged compact city strip', async ({
      supply,
    }) => {
      await supply.open();
      await supply.selectCity('source');
      await supply.shouldKeepCompactGeometry();
      await supply.startRoute();
      await supply.selectCity('enemy');
      await supply.shouldShowTargetingError();
      await supply.cancelRoute();
      await supply.shouldHaveNoRoutes();
      await supply.startRoute();
      await supply.selectCity('front');
      await supply.shouldHaveRoute('active');
      await supply.shouldShowDeleteAction();
      await supply.shouldKeepCompactGeometry();
      await supply.removeRoute();
      await supply.shouldHaveNoRoutes();
    });
    test('real batches retain a reserve and the route survives paused reload, then clears on restart', async ({
      supply,
    }) => {
      await supply.open();
      await supply.selectCity('source');
      await supply.startRoute();
      await supply.selectCity('front');
      await supply.runFor(6000);
      await supply.pause();
      await supply.shouldRetainReserveAndDeliver();
      await supply.reload();
      await supply.shouldHaveRoute('active');
      await supply.resume();
      await supply.selectCity('source');
      await supply.shouldShowDeleteAction();
      await supply.restart();
      await supply.shouldHaveNoRoutes();
    });
    test('accepted manual dragging suspends supply until deleted and recreated', async ({
      supply,
    }) => {
      await supply.open();
      await supply.selectCity('source');
      await supply.startRoute();
      await supply.selectCity('front');
      await supply.sendManualOrder();
      await supply.shouldHaveRoute('manual');
      await supply.resume();
      await supply.selectCity('source');
      await supply.removeRoute();
      await supply.startRoute();
      await supply.selectCity('front');
      await supply.shouldHaveRoute('active');
    });
  });
