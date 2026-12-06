import { expect, type Page } from '@playwright/test';

import { applyAiAction, choosePlannedActionWithTrace } from '../../src/game/ai/actions';
import { resolveAiBehavior } from '../../src/game/ai/behaviors';
import type { FactionPlans } from '../../src/game/ai/plans/domain/types';
import { dispatchUnits } from '../../src/game/dispatch';
import { SAVED_GAME_KEY, type SavedGame } from '../../src/game/persistence';
import { createSimulation } from '../../src/game/state';

export class AssaultPlansDriver {
  private planId: string | null = null;
  private readonly errors: string[] = [];
  constructor(private readonly page: Page) {
    page.on('pageerror', (error) => this.errors.push(error.message));
  }
  async openPreparation() {
    await this.page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await this.page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    const territories = [
      { id: 'staging', owner: 'enemy', units: 50, x: 180, y: 300 },
      { id: 'base', owner: 'enemy', units: 50, x: 60, y: 420 },
      { id: 'east', owner: 'enemy', units: 50, x: 300, y: 420 },
      { id: 'rear', owner: 'enemy', units: 50, x: 180, y: 460 },
      { id: 'west', owner: 'enemy', units: 50, x: 40, y: 300 },
      { id: 'objective', owner: 'neutral', units: 240, x: 180, y: 160 },
      { id: 'player', owner: 'player', units: 1000, x: 350, y: 20 },
    ];
    await this.page.goto('/tests/fixtures/round.html?passive');
    await this.page.evaluate(({ key, game }) => localStorage.setItem(key, JSON.stringify(game)), {
      key: SAVED_GAME_KEY,
      game: {
        territories,
        state: createSimulation(territories),
        ai: { enemy: resolveAiBehavior('aggressive') },
        phase: 'running',
      },
    });
    await this.page.goto('/');
    await expect(this.page.getByRole('img', { name: 'Territory board' })).toBeVisible();
    await this.page.clock.runFor(2000);
    await expect
      .poll(async () => (await this.saved()).state.aiPlans?.enemy.main?.phase)
      .toBe('prepare');
    this.planId = (await this.plans()).main!.id;
  }
  async openSpentAssault() {
    await this.page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await this.page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    const territories = [
      { id: 'staging', owner: 'enemy', units: 20, x: 180, y: 300 },
      { id: 'rear', owner: 'enemy', units: 80, x: 60, y: 420 },
      { id: 'reserve', owner: 'enemy', units: 80, x: 300, y: 420 },
      { id: 'objective', owner: 'player', units: 100, x: 180, y: 160 },
      { id: 'player', owner: 'player', units: 1000, x: 350, y: 20 },
    ];
    const opening = createSimulation(territories, { unitsPerSecond: 0 });
    this.planId = 'spent-assault';
    const state = {
      ...opening,
      aiPlans: {
        enemy: {
          main: {
            id: this.planId,
            kind: 'capture-hold',
            phase: 'execute',
            objectiveId: 'objective',
            stagingId: 'staging',
            resourceIds: ['staging'],
            createdAtMs: 0,
            updatedAtMs: 0,
            expiresAtMs: 90_000,
            secureSinceMs: null,
            reason: null,
          },
          counterattack: null,
        },
      },
    };
    await this.page.goto('/tests/fixtures/round.html?passive');
    await this.page.evaluate(({ key, game }) => localStorage.setItem(key, JSON.stringify(game)), {
      key: SAVED_GAME_KEY,
      game: {
        territories,
        state,
        ai: { enemy: resolveAiBehavior('aggressive') },
        phase: 'running',
      },
    });
    await this.page.goto('/');
    await this.page.clock.runFor(2000);
    await expect.poll(async () => (await this.plans()).main?.phase).toBe('prepare');
    const main = (await this.plans()).main!;
    expect(main).toMatchObject({
      id: this.planId,
      stagingId: 'staging',
      objectiveId: 'objective',
      expiresAtMs: 90_000,
    });
    expect(main.resourceIds.length).toBeGreaterThan(1);
    expect(
      (await this.saved()).state.transfers.some(
        (transfer) =>
          transfer.owner === 'enemy' &&
          transfer.targetId === 'staging' &&
          transfer.sourceId !== 'staging',
      ),
    ).toBe(true);
  }
  async openIndependentExpansion() {
    await this.page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await this.page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    const territories = [
      { id: 'army', owner: 'enemy', units: 90, x: 20, y: 30 },
      { id: 'objective', owner: 'neutral', units: 5, x: 100, y: 30 },
      { id: 'explorer', owner: 'enemy', units: 1, x: 200, y: 300 },
      { id: 'expansion', owner: 'neutral', units: 10, x: 300, y: 300 },
      { id: 'player', owner: 'player', units: 1000, x: 350, y: 450 },
    ];
    const opening = createSimulation(territories, { unitsPerSecond: 0 });
    const first = choosePlannedActionWithTrace(opening);
    expect(first.plans.main?.objectiveId).toBe('objective');
    this.planId = first.plans.main!.id;
    const attacking = applyAiAction(
      { ...opening, aiPlans: { enemy: first.plans } },
      first.action!,
      'enemy',
    );
    const state = {
      ...attacking,
      territories: attacking.territories.map((city) =>
        city.id === 'explorer' ? { ...city, units: 60 } : city,
      ),
    };
    await this.page.goto('/tests/fixtures/round.html?passive');
    await this.page.evaluate(({ key, game }) => localStorage.setItem(key, JSON.stringify(game)), {
      key: SAVED_GAME_KEY,
      game: { territories, state, ai: { enemy: resolveAiBehavior('balanced') }, phase: 'running' },
    });
    await this.page.goto('/');
    await this.page.clock.runFor(2000);
  }
  async shouldExpandWithoutRedirectingMainArmy() {
    await expect
      .poll(async () =>
        (await this.saved()).state.transfers.some(
          (transfer) =>
            transfer.owner === 'enemy' &&
            transfer.sourceId === 'explorer' &&
            transfer.targetId === 'expansion',
        ),
      )
      .toBe(true);
    const main = (await this.plans()).main;
    expect(main).toMatchObject({
      id: this.planId,
      objectiveId: 'objective',
      stagingId: 'army',
      resourceIds: ['army'],
      expiresAtMs: 90_000,
    });
    expect((await this.plans()).counterattack).toBeNull();
    expect(this.errors).toEqual([]);
  }
  async openExposedFlank() {
    await this.page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await this.page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    const territories = [
      { id: 'army', owner: 'enemy', units: 90, x: 20, y: 30 },
      { id: 'objective', owner: 'neutral', units: 5, x: 100, y: 30 },
      { id: 'raider', owner: 'enemy', units: 1, x: 200, y: 200 },
      { id: 'exposed', owner: 'player', units: 200, x: 300, y: 200 },
      { id: 'sink', owner: 'player', units: 1000, x: 350, y: 400 },
    ];
    const opening = createSimulation(territories, { unitsPerSecond: 0 });
    const first = choosePlannedActionWithTrace(opening);
    expect(first.plans.main?.objectiveId).toBe('objective');
    this.planId = first.plans.main!.id;
    const attacking = applyAiAction(
      { ...opening, aiPlans: { enemy: first.plans } },
      first.action!,
      'enemy',
    );
    const current = {
      ...attacking,
      territories: attacking.territories.map((city) =>
        city.id === 'raider'
          ? { ...city, units: 60 }
          : city.id === 'exposed'
            ? { ...city, units: 20 }
            : city,
      ),
    };
    const state = dispatchUnits(current, 'exposed', 'sink', 'player');
    await this.page.goto('/tests/fixtures/round.html?passive');
    await this.page.evaluate(({ key, game }) => localStorage.setItem(key, JSON.stringify(game)), {
      key: SAVED_GAME_KEY,
      game: { territories, state, ai: { enemy: resolveAiBehavior('balanced') }, phase: 'running' },
    });
    await this.page.goto('/');
    await this.page.clock.runFor(2000);
  }
  async shouldCounterattackWithoutStealingMainArmy() {
    await expect.poll(async () => (await this.plans()).counterattack?.phase).toBe('execute');
    const plans = await this.plans();
    expect(plans.main?.id).toBe(this.planId);
    expect(plans.counterattack).toMatchObject({ objectiveId: 'exposed', resourceIds: ['raider'] });
    expect(plans.main?.resourceIds).not.toContain('raider');
    expect(
      (await this.saved()).state.transfers.some(
        (t) => t.owner === 'enemy' && t.sourceId === 'raider' && t.targetId === 'exposed',
      ),
    ).toBe(true);
    await this.page.getByRole('button', { name: 'Show enemy dashboard' }).click();
    await expect(
      this.page.getByRole('group', { name: 'Limited counterattack', exact: true }),
    ).toContainText('Executing');
    expect(this.errors).toEqual([]);
  }
  private async saved(): Promise<SavedGame> {
    return JSON.parse(
      (await this.page.evaluate((key) => localStorage.getItem(key), SAVED_GAME_KEY))!,
    );
  }
  private async plans(): Promise<FactionPlans> {
    return (await this.saved()).state.aiPlans!.enemy;
  }
  async shouldShowPreparation() {
    await this.page.getByRole('button', { name: 'Show enemy dashboard' }).click();
    const main = this.page.getByRole('group', { name: 'Main plan', exact: true });
    await expect(main).toContainText('Preparing');
    await expect(main).toContainText('Capture and hold');
    await this.page
      .getByRole('button', { name: 'Close enemy dashboard', exact: true })
      .last()
      .click();
  }
  async shouldKeepPlanAcrossPauseReload() {
    await this.page.getByRole('button', { name: 'Pause', exact: true }).click();
    const before = await this.plans();
    await this.page.reload();
    await expect(this.page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
    expect(await this.plans()).toEqual(before);
    await this.page.getByRole('button', { name: 'Resume', exact: true }).click();
  }
  async shouldCaptureWithSamePlan() {
    await this.page.getByRole('button', { name: 'Show enemy dashboard' }).click();
    const evaluation = async () =>
      Number(
        (await this.page.getByText(/^Evaluation #/).allTextContents())
          .join('')
          .match(/Evaluation #(\d+)/)?.[1] ?? 0,
      );
    const phases = new Set<string>(['prepare']);
    let captured = false;
    for (let i = 0; i < 75; i++) {
      const previous = (await this.plans()).main;
      if (previous?.id !== this.planId) break;
      const previousEvaluation = await evaluation();
      await this.page.clock.runFor(1300);
      // Activity-only replies no longer force saves. Wait for the real worker,
      // not a persistence heartbeat; plan transitions/orders still save normally.
      await expect.poll(evaluation).toBeGreaterThan(previousEvaluation);
      const state = (await this.saved()).state;
      const plan = state.aiPlans!.enemy.main!;
      expect(plan.id).toBe(this.planId);
      phases.add(plan.phase);
      captured ||= state.territories.find((c) => c.id === 'objective')?.owner === 'enemy';
      if (plan.phase === 'finish' || plan.phase === 'cancel') break;
    }
    expect(phases).toEqual(new Set(['prepare', 'execute', 'secure', 'finish']));
    expect(captured).toBe(true);
    expect(this.errors).toEqual([]);
  }
}
