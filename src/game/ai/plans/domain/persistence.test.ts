import { expect, it } from 'vitest';

import { choosePlannedActionWithTrace } from '@/game/ai/actions';
import { readSavedGame, writeSavedGame } from '@/game/persistence';
import { createSession } from '@/game/session';
import { createSimulation } from '@/game/state';

it('retains enemy plan identity and deadline through save/restore but clears on restart', () => {
  const territories = [
    { id: 'base', owner: 'enemy', units: 90, x: 50, y: 50 },
    { id: 'target', owner: 'neutral', units: 10, x: 150, y: 50 },
    { id: 'home', owner: 'player', units: 200, x: 150, y: 350 },
  ];
  const state = createSimulation(territories);
  const { plans } = choosePlannedActionWithTrace(state);
  expect(plans.main).not.toBeNull();
  const session = createSession(territories, null);
  session.start();
  session.acceptFactionPlans('enemy', plans);
  let raw = '';
  const storage = {
    getItem: () => raw,
    setItem: (_key: string, value: string) => {
      raw = value;
    },
  };
  writeSavedGame({ state: session.state, territories, ai: null, phase: 'paused' }, storage);

  const saved = readSavedGame(storage)!;
  expect(saved.state.aiPlans?.enemy).toEqual(plans);
  const restored = createSession(territories, null, saved.state.rules, {
    initialState: saved.state,
    initialPhase: saved.phase,
  });
  expect(restored.state.aiPlans?.enemy.main?.id).toBe(plans.main?.id);
  restored.restart();
  expect(restored.state.aiPlans).toBeUndefined();

  const corrupted = JSON.parse(raw);
  corrupted.state.aiPlans.enemy.main.objectiveId = 'missing';
  expect(readSavedGame({ getItem: () => JSON.stringify(corrupted) })).toBeNull();
});
