import { expect, type Page } from '@playwright/test';

import { SAVED_GAME_KEY, type SavedGame } from '../../src/game/persistence';
import { createSimulation } from '../../src/game/state';

const cities = [
  { id: 'source', owner: 'player', units: 30, x: 70, y: 380 },
  { id: 'front', owner: 'player', units: 10, x: 70, y: 280 },
  { id: 'other', owner: 'player', units: 20, x: 270, y: 380 },
  { id: 'enemy', owner: 'enemy', units: 30, x: 180, y: 70 },
];

export class SupplyRoutesDriver {
  private geometry: { board: unknown; strip: unknown } | null = null;
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await this.page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    await this.page.goto('/tests/fixtures/round.html?passive');
    await this.page.evaluate(({ key, game }) => localStorage.setItem(key, JSON.stringify(game)), {
      key: SAVED_GAME_KEY,
      game: {
        territories: cities,
        state: createSimulation(cities, { unitsPerSecond: 0 }),
        ai: null,
        phase: 'running',
      },
    });
    await this.page.goto('/');
    await expect(this.page.getByRole('img', { name: 'Territory board' })).toBeVisible();
    this.geometry = {
      board: await this.page.getByRole('img', { name: 'Territory board' }).boundingBox(),
      strip: await this.page.locator('.city-action-strip').boundingBox(),
    };
  }
  private async point(id: string) {
    const city = cities.find((c) => c.id === id)!;
    const box = (await this.page.getByRole('img', { name: 'Territory board' }).boundingBox())!;
    const scale = Math.min(box.width / 360, box.height / 480);
    return {
      x: box.x + (box.width - 360 * scale) / 2 + city.x * scale,
      y: box.y + (box.height - 480 * scale) / 2 + city.y * scale,
    };
  }
  async selectCity(id: string) {
    const p = await this.point(id);
    await this.page.touchscreen.tap(p.x, p.y);
  }
  async startRoute() {
    await this.page.getByRole('button', { name: 'Create supply route', exact: true }).click();
  }
  async cancelRoute() {
    await this.page.getByRole('button', { name: 'Cancel', exact: true }).click();
  }
  async removeRoute() {
    await this.page.getByRole('button', { name: 'Remove supply route', exact: true }).click();
  }
  async runFor(ms: number) {
    await this.page.clock.runFor(ms);
  }
  async pause() {
    await this.page.getByRole('button', { name: 'Pause', exact: true }).click();
  }
  async resume() {
    await this.page.getByRole('button', { name: 'Resume', exact: true }).click();
  }
  async reload() {
    await this.page.reload();
    await expect(this.page.getByRole('img', { name: 'Territory board' })).toBeVisible();
  }
  async restart() {
    await this.page.getByRole('button', { name: 'Restart', exact: true }).click();
  }
  private async saved(): Promise<SavedGame> {
    return JSON.parse(
      (await this.page.evaluate((key) => localStorage.getItem(key), SAVED_GAME_KEY))!,
    );
  }
  async shouldHaveRoute(status: string) {
    expect((await this.saved()).state.supplyRoutes).toEqual([
      expect.objectContaining({ sourceId: 'source', targetId: 'front', status }),
    ]);
  }
  async shouldHaveNoRoutes() {
    expect((await this.saved()).state.supplyRoutes ?? []).toEqual([]);
  }
  async shouldRetainReserveAndDeliver() {
    const state = (await this.saved()).state;
    expect(state.territories.find((c) => c.id === 'source')?.units).toBe(10);
    expect(state.territories.find((c) => c.id === 'front')!.units).toBeGreaterThan(10);
    expect(
      state.territories.reduce((sum, c) => sum + c.units, 0) +
        state.transfers.reduce((sum, t) => sum + t.units, 0),
    ).toBe(90);
  }
  async shouldShowTargetingError() {
    await expect(this.page.getByRole('region', { name: 'Selected city controls' })).toContainText(
      'Choose a friendly city',
    );
  }
  async shouldShowDeleteAction() {
    const button = this.page.getByRole('button', { name: 'Remove supply route' });
    await expect(button).toBeVisible();
    await expect(button.locator('svg')).toHaveCount(2);
    await expect(this.page.locator('.city-action-strip')).not.toContainText('Keep 10');
  }
  async shouldKeepCompactGeometry() {
    expect({
      board: await this.page.getByRole('img', { name: 'Territory board' }).boundingBox(),
      strip: await this.page.locator('.city-action-strip').boundingBox(),
    }).toEqual(this.geometry);
    const box = (await this.page.locator('.city-action-strip').boundingBox())!;
    expect(box.height).toBe(66);
    for (const button of await this.page.locator('.city-action-strip').getByRole('button').all()) {
      const b = (await button.boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.x).toBeGreaterThanOrEqual(box.x);
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
    }
  }
  async sendManualOrder() {
    const a = await this.point('source'),
      b = await this.point('other');
    const cdp = await this.page.context().newCDPSession(this.page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [b] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await cdp.detach();
    }
    await this.pause();
  }
}
