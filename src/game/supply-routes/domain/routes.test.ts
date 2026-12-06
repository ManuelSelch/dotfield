import { beforeEach, describe, expect, it } from 'vitest';

import { dispatchUnits } from '@/game/dispatch';
import { createSession } from '@/game/session';
import { createSimulation } from '@/game/state';
import type { SimulationState, Territory } from '@/game/types';
import { advanceWorldStep } from '@/game/world-step';

import { removeSupplyRoute, setSupplyRoute, suspendSupplyRoute, tickSupplyRoutes } from './routes';

let state: SimulationState;
const cities: readonly Territory[] = [
  { id: 'a', owner: 'player', units: 24, x: 50, y: 350 },
  { id: 'b', owner: 'player', units: 10, x: 150, y: 350 },
  { id: 'c', owner: 'player', units: 10, x: 250, y: 350 },
  { id: 'foe', owner: 'enemy', units: 30, x: 150, y: 50 },
];
beforeEach(() => {
  state = createSimulation(cities, { unitsPerSecond: 0 });
});

describe('automatic supply routes', () => {
  it('creates one friendly legal destination without spending or manufacturing troops', () => {
    const routed = setSupplyRoute(state, 'a', 'b');

    expect(routed.supplyRoutes).toEqual([
      { sourceId: 'a', targetId: 'b', owner: 'player', status: 'active', nextDispatchMs: 0 },
    ]);
    expect(routed.territories).toEqual(state.territories);
    expect(setSupplyRoute(state, 'a', 'foe')).toBe(state);
    expect(setSupplyRoute(state, 'foe', 'a')).toBe(state);
    expect(setSupplyRoute(state, 'a', 'a')).toBe(state);
    expect(setSupplyRoute(state, 'missing', 'b')).toBe(state);
  });
  it('sends at most one normal batch per cadence and never spends the ten troop reserve', () => {
    let next = tickSupplyRoutes(setSupplyRoute(state, 'a', 'b'));

    expect(next.territories[0].units).toBe(19);
    expect(next.transfers).toHaveLength(1);
    expect(next.transfers[0]).toMatchObject({
      units: 5,
      elapsedMs: 0,
      owner: 'player',
      sourceId: 'a',
      targetId: 'b',
    });
    expect(tickSupplyRoutes(next)).toBe(next);
    next = tickSupplyRoutes({ ...next, elapsedMs: 600 });
    next = tickSupplyRoutes({ ...next, elapsedMs: 1200 });
    expect(next.territories[0].units).toBe(10);
    expect(next.transfers.map((t) => t.units)).toEqual([5, 5, 4]);
    expect(tickSupplyRoutes({ ...next, elapsedMs: 1800 }).territories[0].units).toBe(10);
  });
  it('replaces destinations, preserves airborne troops and cancels previous queued orders', () => {
    const sent = dispatchUnits(state, 'a', 'c');
    const next = setSupplyRoute(sent, 'a', 'b');

    expect(next.transfers).toEqual(sent.transfers.filter((t) => t.elapsedMs >= 0));
    expect(next.territories).toEqual(sent.territories);
    expect(setSupplyRoute(next, 'a', 'c').supplyRoutes?.map((r) => r.targetId)).toEqual(['c']);
    expect(removeSupplyRoute(next, 'a').supplyRoutes).toEqual([]);
    expect(removeSupplyRoute(next, 'missing')).toBe(next);
  });
  it('rejects direct and longer cycles while accepting a forward supply chain', () => {
    const first = setSupplyRoute(state, 'a', 'b');
    expect(setSupplyRoute(first, 'b', 'a')).toBe(first);
    const chain = setSupplyRoute(first, 'b', 'c');
    expect(chain.supplyRoutes).toHaveLength(2);
    expect(setSupplyRoute(chain, 'c', 'a')).toBe(chain);
  });
  it('suspends endpoint losses, illegal paths and explicit manual overrides without auto-resume', () => {
    const routed = setSupplyRoute(state, 'a', 'b');
    const lost = {
      ...routed,
      territories: routed.territories.map((c) => (c.id === 'b' ? { ...c, owner: 'enemy' } : c)),
    };
    const suspended = tickSupplyRoutes(lost);
    expect(suspended.supplyRoutes?.[0].status).toBe('lost');
    const recaptured = { ...suspended, territories: state.territories };
    expect(tickSupplyRoutes(recaptured).transfers).toHaveLength(0);
    const manual = suspendSupplyRoute(routed, 'a');
    expect(tickSupplyRoutes(manual).supplyRoutes?.[0].status).toBe('manual');
    expect(tickSupplyRoutes(manual).transfers).toHaveLength(0);
  });
  it('obeys river restrictions and keeps a ten-unit source eligible for configuration', () => {
    const river = {
      top: 225,
      bottom: 255,
      bridges: [{ id: 'bridge', northId: 'foe', southId: 'a', width: 64 }],
    };
    const friendlyNorth = {
      ...state,
      river,
      territories: state.territories.map((c) => (c.id === 'foe' ? { ...c, owner: 'player' } : c)),
    };
    expect(setSupplyRoute(friendlyNorth, 'b', 'foe')).toBe(friendlyNorth);
    expect(setSupplyRoute(friendlyNorth, 'a', 'foe').supplyRoutes).toHaveLength(1);
    expect(setSupplyRoute(state, 'b', 'c').supplyRoutes).toHaveLength(1);
  });
  it('runs real travel and growth, including long versus partitioned updates', () => {
    const initial = setSupplyRoute(state, 'a', 'b');
    const long = advanceWorldStep(initial, 4000);
    let short = initial;
    for (let i = 0; i < 80; i++) short = advanceWorldStep(short, 50);

    expect(long).toEqual(short);
    expect(long.territories[0].units).toBe(10);
    expect(long.territories[1].units).toBeGreaterThan(10);
    expect(
      long.territories.reduce((sum, c) => sum + c.units, 0) +
        long.transfers.reduce((sum, t) => sum + t.units, 0),
    ).toBe(74);
  });
  it('suspends on a committed capture and never turns automatic supply into new attacks', () => {
    const opening = {
      ...state,
      territories: state.territories.map((c) =>
        c.id === 'a'
          ? { ...c, units: 100 }
          : c.id === 'foe'
            ? { ...c, units: 200, x: 110, y: 350 }
            : c,
      ),
    };
    const assault = dispatchUnits(setSupplyRoute(opening, 'a', 'b'), 'foe', 'b', 'enemy');

    const captured = advanceWorldStep(assault, 1800);
    expect(captured.territories[1].owner).toBe('enemy');
    expect(captured.supplyRoutes?.[0].status).toBe('lost');
    const committed = captured.nextTransferId;
    const later = advanceWorldStep(captured, 3000);

    expect(later.nextTransferId).toBe(committed);
    expect(later.territories[0].units).toBe(captured.territories[0].units);
  });
  it('freezes routes when terminal', () => {
    const terminal = { ...setSupplyRoute(state, 'a', 'b'), roundStatus: 'victory' as const };
    expect(tickSupplyRoutes(terminal)).toBe(terminal);
  });
  it('session manual orders suspend only after acceptance, pause/hidden freeze, restart clears routes', () => {
    const session = createSession(cities, null, { unitsPerSecond: 0 });
    session.start();
    session.setSupplyRoute('a', 'b');
    session.dispatch('a', 'a');
    expect(session.state.supplyRoutes?.[0].status).toBe('active');
    session.dispatch('a', 'c');
    expect(session.state.supplyRoutes?.[0].status).toBe('manual');
    session.pause();
    const paused = session.state;
    session.setSupplyRoute('a', 'b');
    session.frame(5000);
    expect(session.state).toBe(paused);
    session.resume();
    session.setHidden(true);
    session.frame(9000);
    expect(session.state).toBe(paused);
    session.restart();
    expect(session.state.supplyRoutes ?? []).toEqual([]);
  });
});
