import { expect, type Page } from '@playwright/test';

export class WorkloadDriver {
  constructor(private readonly page: Page) {}

  private get readout() {
    return this.page.getByRole('region', { name: 'Match workload' });
  }

  async play({ diagnostics }: { diagnostics: boolean }) {
    await this.page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await this.page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    await this.page.goto(diagnostics ? '/?workload=1' : '/');
    await this.page.getByRole('button', { name: 'Play', exact: true }).tap();
    await expect(this.page.getByRole('img', { name: 'Territory board' })).toBeVisible();
  }

  async pause() {
    await this.page.getByRole('button', { name: 'Pause', exact: true }).tap();
  }

  async restart() {
    await this.page.getByRole('button', { name: 'Restart', exact: true }).tap();
  }

  async waitForSampleWindow() {
    await this.page.clock.runFor(10_100);
  }

  async shouldBeCollecting() {
    await expect(this.readout.getByText('Collecting', { exact: true })).toBeVisible();
    await expect(this.readout.getByText('—', { exact: true })).toHaveCount(3);
  }

  async shouldFitBetweenControls() {
    const readout = await this.readout.boundingBox();
    const nav = await this.page.getByRole('group', { name: 'Navigation controls' }).boundingBox();
    const session = await this.page.getByRole('group', { name: 'Game controls' }).boundingBox();
    expect(readout).not.toBeNull();
    expect(nav).not.toBeNull();
    expect(session).not.toBeNull();
    expect(nav!.x + nav!.width).toBeLessThanOrEqual(readout!.x);
    expect(readout!.x + readout!.width).toBeLessThanOrEqual(session!.x);
  }

  async shouldShowRates() {
    await expect(this.readout).toBeVisible();
    await expect(this.readout.getByText('Collecting', { exact: true })).toHaveCount(0);
    await expect(this.readout.getByRole('definition')).toHaveCount(3);
    for (const value of await this.readout.getByRole('definition').allTextContents())
      expect(value.trim()).toMatch(/^\d+ milliseconds per second$/);
  }

  async shouldFreezeWhilePaused() {
    await expect(this.readout.getByText('Paused', { exact: true })).toBeVisible();
    const rates = await this.readout.getByRole('definition').allTextContents();
    await this.waitForSampleWindow();
    expect(await this.readout.getByRole('definition').allTextContents()).toEqual(rates);
  }

  async shouldNotShowDiagnostics() {
    await expect(this.readout).toHaveCount(0);
  }
}
