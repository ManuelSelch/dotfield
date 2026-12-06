import { describe, expect, it } from 'vitest';

import { resolveCombat } from './combat';
import type { GameEvent } from './events';
import { createSession } from './session';
import { createSimulation } from './state';
import { advanceWorldStep } from './world-step';

const opening = [
  { id: 'a', x: 30, y: 30, owner: 'player', units: 20 },
  { id: 'b', x: 70, y: 30, owner: 'enemy', units: 2 },
];
function recordedSession() {
  const events: GameEvent[] = [];
  const starts: number[] = [];
  const session = createSession(
    opening,
    null,
    { unitsPerSecond: 0 },
    {
      observer: {
        start: (state) => starts.push(state.elapsedMs),
        event: (event) => events.push(event),
      },
    },
  );
  session.start();
  return { session, events, starts };
}
describe('live event logging', () => {
  it('distinguishes player and AI commands, rejection and outcomes', () => {
    const { session, events } = recordedSession();
    session.dispatch('missing', 'b');
    session.applyFactionAction(
      { type: 'ground', sourceId: 'b', targetId: 'a', kind: 'attack', score: 0 },
      'enemy',
    );
    session.dispatch('a', 'b');
    session.frame(0);
    for (let time = 50; time <= 5000; time += 50) session.frame(time);

    expect(
      events.filter((e) => e.kind === 'command').map((e) => [e.origin, e.data.accepted]),
    ).toEqual([
      ['player', false],
      ['ai', true],
      ['player', true],
    ]);
    expect(events.some((e) => e.kind === 'arrival' && e.data.transferId)).toBe(true);
    expect(events.some((e) => e.kind === 'capture' && e.data.oldOwner === 'enemy')).toBe(true);
    expect(events.some((e) => e.kind === 'match-result')).toBe(true);
    expect(events.every((e, i) => i === 0 || e.atMs >= events[i - 1].atMs)).toBe(true);
  });
  it('retains capture and recapture within one committed simulation update', () => {
    const events: GameEvent[] = [];
    const state = createSimulation(
      [...opening, { id: 'c', x: 200, y: 200, owner: 'enemy', units: 3 }],
      { unitsPerSecond: 0 },
    );
    const batch = {
      sourceId: 'a',
      targetId: 'b',
      units: 5,
      formationSize: 5,
      dotSlots: [0, 1, 2, 3, 4],
      from: { x: 30, y: 30 },
      to: { x: 70, y: 30 },
      durationMs: 1,
      elapsedMs: 1,
    };

    const result = resolveCombat(
      {
        ...state,
        elapsedMs: 100,
        arrivals: [
          { ...batch, id: 1, owner: 'player' },
          { ...batch, id: 2, owner: 'enemy' },
        ],
      },
      (event) => events.push(event),
    );

    expect(result.territories.find((city) => city.id === 'b')?.owner).toBe('enemy');
    expect(
      events.filter((event) => event.kind === 'capture').map((event) => event.data.newOwner),
    ).toEqual(['player', 'enemy']);
    expect(events.every((event) => event.atMs === 100)).toBe(true);
    expect(advanceWorldStep(state, 500)).toEqual(advanceWorldStep(state, 500, undefined, () => {}));
  });
  it('logs actual conversion cost and retains causal command identity', () => {
    const events: GameEvent[] = [];
    const session = createSession(
      opening.map((city) => ({ ...city, units: 50 })),
      null,
      { unitsPerSecond: 0 },
      { observer: { start: () => {}, event: (event) => events.push(event) } },
    );
    session.start();

    session.convert('a', 'defender');

    const command = events.find((event) => event.kind === 'command')!;
    expect(command.data.accepted).toBe(true);
    expect(events.find((event) => event.kind === 'conversion')?.data).toMatchObject({
      commandId: command.data.commandId,
      cost: 20,
      cityType: 'defender',
      previousType: 'production',
    });
  });
  it('does not log forecast stepping and restarts a separate match', () => {
    const { session, events, starts } = recordedSession();
    session.pause();
    const count = events.length;
    session.frame(10000);

    expect(events).toHaveLength(count);
    session.restart();
    expect(starts).toEqual([0, 0]);
    expect(events.some((e) => e.kind === 'interrupted')).toBe(true);
  });
});
