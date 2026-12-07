import { expect, type Download, type Page } from '@playwright/test';

import { SAVED_GAME_KEY } from '../../src/game/persistence';
import { createSimulation } from '../../src/game/state';
import { HISTORY_KEY } from '../../src/match-history/infra/local-history';

export class HistoryDriver {
  private downloaded: Record<string, unknown> | null = null;
  constructor(private readonly page: Page) {}
  async openHome() {
    await this.page.goto('/');
    await this.page.getByRole('button', { name: 'Play', exact: true }).waitFor();
  }
  async finishOrdinaryMatch() {
    await this.page.getByRole('button', { name: 'Play', exact: true }).click();
    await this.page.getByRole('img', { name: 'Territory board' }).waitFor();
    await this.page.getByRole('button', { name: 'Home', exact: true }).click();
  }
  async shouldNotOfferInGameSharing() {
    await this.openHome();
    await this.page.getByRole('button', { name: 'Play', exact: true }).click();
    await this.page.getByRole('img', { name: 'Territory board' }).waitFor();

    await expect(this.page.getByRole('button', { name: 'Share or export match log' })).toHaveCount(
      0,
    );
    await expect(this.page.locator('.city-action-strip')).toBeEmpty();
  }
  async openResult(result: 'victory' | 'defeat') {
    const territories = [
      { id: 'home', owner: 'player', units: 20, x: 60, y: 300 },
      { id: 'enemy', owner: 'enemy', units: 1, x: 250, y: 100 },
    ];
    const opening = createSimulation(territories, { unitsPerSecond: 0 });
    const state = {
      ...opening,
      territories: opening.territories.map((city) => ({
        ...city,
        owner: result === 'victory' ? 'player' : 'enemy',
      })),
      elapsedMs: 123000,
      roundStatus: result,
    };
    await this.page.goto('/');
    await this.page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
      key: SAVED_GAME_KEY,
      value: { territories, state, ai: null, phase: 'paused' },
    });
    await this.page.reload();
    await this.page
      .getByRole('heading', { name: result === 'victory' ? 'Victory' : 'Defeat', exact: true })
      .waitFor();
  }
  async writeResultNote(text: string) {
    await this.page.getByRole('textbox', { name: 'Note', exact: true }).fill(text);
  }
  async goHome() {
    await this.page.getByRole('button', { name: 'Home', exact: true }).click();
  }
  async openHistory() {
    await this.page.getByRole('button', { name: 'History', exact: true }).click();
  }
  async shouldShowMatches(count: number) {
    await expect(this.page.locator('.match-history__row')).toHaveCount(count);
  }
  async shouldShowNote(text: string) {
    await expect(this.page.getByText(text, { exact: true })).toBeVisible();
  }
  async reloadHistory() {
    await this.page.reload();
    await this.openHistory();
  }
  private async readDownload(download: Download) {
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
    this.downloaded = JSON.parse(Buffer.concat(chunks).toString());
  }
  async exportAll() {
    const pending = this.page.waitForEvent('download');
    await this.page.getByRole('button', { name: /^Export all/ }).click();
    await this.readDownload(await pending);
  }
  async shouldExportMatches(count: number) {
    expect(this.downloaded?.format).toBe('dotfield.matches');
    const matches = this.downloaded?.matches as {
      events: unknown[];
      initial: unknown;
      notes: unknown[];
      samples?: unknown;
    }[];
    expect(matches).toHaveLength(count);
    for (const match of matches) {
      expect(match.initial).toBeTruthy();
      expect(match.events.length).toBeGreaterThan(0);
      expect(match.samples).toBeUndefined();
    }
  }
  async markSent() {
    await this.page.getByRole('button', { name: 'Mark as sent', exact: true }).click();
  }
  async showSent() {
    await this.page.getByRole('button', { name: /^Sent \(/ }).click();
  }
  async cancelDeletion() {
    await this.page.getByRole('button', { name: 'Delete all logs', exact: true }).click();
    await this.page.getByRole('button', { name: 'Cancel', exact: true }).click();
  }
  async deleteAll() {
    await this.page.getByRole('button', { name: 'Delete all logs', exact: true }).click();
    await this.page.getByRole('button', { name: 'Delete all', exact: true }).click();
  }
  async shouldRetainHistoryOnDevice(count: number) {
    await expect
      .poll(
        async () =>
          JSON.parse(
            await this.page.evaluate((key) => localStorage.getItem(key) ?? '[]', HISTORY_KEY),
          ).matches.length,
      )
      .toBe(count);
  }
  async cancelNativeSharing() {
    await this.page.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: () => Promise.reject(new DOMException('Canceled', 'AbortError')),
      });
    });
    await this.page.getByRole('button', { name: /^Export all/ }).click();
    await expect(
      this.page.getByText('Sharing canceled. Logs kept unsent.', { exact: true }),
    ).toBeVisible();
    await expect(this.page.getByRole('button', { name: 'Mark as sent', exact: true })).toHaveCount(
      0,
    );
  }
}
