import { applyAiAction, type AiAction } from './ai/actions';
import { DEFAULT_AI, type AiConfig } from './ai/config';
import { planTransitions } from './ai/plans/domain/transitions';
import type { FactionPlans } from './ai/plans/domain/types';
import { isFactionPlans } from './ai/plans/domain/validation';
import type { AiConfigurations } from './ai/tick';
import { createClock } from './clock';
import type { GameEventSink, SessionObserver } from './events';
import { snapshotTerritories } from './features/snapshot';
import { recordCommand } from './record-command';
import type { RelayDefinition } from './relay';
import { createRiver, type River } from './river';
import { advanceRound, evaluateRound } from './round';
import { createRules } from './rules';
import { createSimulation } from './state';
import {
  removeSupplyRoute,
  setSupplyRoute,
  suspendSupplyRoute,
} from './supply-routes/domain/routes';
import { createTerrain } from './terrain/terrain';
import type { Terrain } from './terrain/types';
import type { CityType } from './types';
import type { FactionId, RulesInput, Territory } from './types';
import type { SimulationState } from './types';

export type SessionPhase = 'ready' | 'running' | 'paused';

interface SessionOptions {
  observer?: SessionObserver;
  initialState?: SimulationState;
  initialPhase?: Exclude<SessionPhase, 'ready'>;
  river?: River;
  terrain?: Terrain;
  relay?: RelayDefinition;
}

// UI-independent lifecycle. Round outcomes remain separate from user pause/start state.
export function createSession(
  territories: readonly Territory[],
  ai: AiConfig | AiConfigurations | null = DEFAULT_AI,
  rules?: RulesInput,
  options: SessionOptions = {},
) {
  const opening = snapshotTerritories(territories);
  const riverInput = options.river ?? options.initialState?.river;
  const river = riverInput ? createRiver(riverInput, opening) : undefined;
  const terrainInput = options.terrain ?? options.initialState?.terrain;
  const terrain = terrainInput ? createTerrain(terrainInput) : undefined;
  const relayInput = options.relay ?? options.initialState?.relay;
  const relay =
    relayInput &&
    Object.freeze({
      cityId: relayInput.cityId,
      activateAtMs: relayInput.activateAtMs,
      targetMs: relayInput.targetMs,
    });
  const resolvedRules = createRules(rules);
  const policy = ai
    ? 'decisionIntervalMs' in ai
      ? { ...ai }
      : (Object.fromEntries(
          Object.entries(ai).map(([id, config]) => [id, config && { ...config }]),
        ) as Partial<Record<FactionId, AiConfig>>)
    : null;
  let state =
    options.initialState ??
    evaluateRound(createSimulation(opening, resolvedRules, river, terrain, relay));
  let phase: SessionPhase = options.initialState ? (options.initialPhase ?? 'paused') : 'ready';
  let hidden = false;
  let clock = createClock();
  const active = () => phase === 'running' && !hidden && state.roundStatus === 'playing';
  const emit: GameEventSink = (event) => {
    try {
      options.observer?.event(event);
    } catch {
      /* Telemetry cannot break gameplay. */
    }
  };
  function begin(restored: boolean, restart = false) {
    try {
      options.observer?.start(state, restored, restart);
    } catch {
      /* Gameplay remains available. */
    }
  }
  function lifecycle(kind: string) {
    emit({ atMs: state.elapsedMs, kind, origin: 'recorder', factionId: null, data: {} });
  }
  const commandPrefix = crypto.randomUUID();
  let commandId = 0;
  function apply(
    action: AiAction,
    factionId: string,
    origin: 'player' | 'ai',
    decisionId?: string,
  ) {
    const before = state;
    if (active()) state = applyAiAction(state, action, factionId);
    if (state !== before && origin === 'player' && action.type !== 'convert') {
      state = suspendSupplyRoute(state, action.sourceId);
      if (state.supplyRoutes !== before.supplyRoutes)
        emit({
          atMs: state.elapsedMs,
          kind: 'supply-route',
          origin: 'player',
          factionId,
          data: { action: 'suspended', sourceId: action.sourceId, reason: 'manual' },
        });
    }
    recordCommand(
      before,
      state,
      action,
      factionId,
      origin,
      `${commandPrefix}-${++commandId}`,
      emit,
      decisionId,
      !active(),
    );
    return state;
  }
  function result() {
    const alive = new Set(
      state.territories.filter((city) => city.owner !== 'neutral').map((city) => city.owner),
    );
    for (const transfer of state.transfers)
      if (transfer.units > 0 && transfer.elapsedMs >= 0) alive.add(transfer.owner);
    for (const plane of Object.values(state.aircraft ?? {}))
      if (plane.cargo > 0) alive.add(plane.owner);
    const winner = state.outcome?.winner ?? (alive.size === 1 ? [...alive][0] : null);
    emit({
      atMs: state.elapsedMs,
      kind: 'match-result',
      origin: 'simulation',
      factionId: winner,
      data: {
        status: state.roundStatus,
        winner,
        reason:
          state.outcome?.reason ??
          (state.roundStatus === 'defeat' && alive.size > 1 ? 'player-eliminated' : 'conquest'),
      },
    });
  }
  begin(!!options.initialState);
  if (state.roundStatus !== 'playing') result();
  return {
    get state() {
      return state;
    },
    get phase() {
      return phase;
    },
    get active() {
      return active();
    },
    start() {
      if (phase !== 'ready' || state.roundStatus !== 'playing') return;
      phase = 'running';
      lifecycle('match-start');
      clock.reset();
    },
    pause() {
      if (phase !== 'running' || state.roundStatus !== 'playing') return;
      phase = 'paused';
      lifecycle('pause');
      clock.reset();
    },
    resume() {
      if (phase !== 'paused' || state.roundStatus !== 'playing') return;
      phase = 'running';
      lifecycle('resume');
      clock.reset();
    },
    setHidden(value: boolean) {
      if (hidden === value) return;
      hidden = value;
      lifecycle(value ? 'background' : 'foreground');
      clock.reset();
    },
    restart() {
      if (state.roundStatus === 'playing') lifecycle('interrupted');
      state = evaluateRound(createSimulation(opening, resolvedRules, river, terrain, relay));
      phase = 'ready';
      clock = createClock();
      commandId = 0;
      begin(false, true);
    },
    frame(timestampMs: number) {
      const before = state;
      if (active()) state = advanceRound(state, clock.advance(timestampMs), policy, emit);
      if (before.roundStatus === 'playing' && state.roundStatus !== 'playing') result();
      return state;
    },
    setSupplyRoute(sourceId: string, targetId: string) {
      if (!active()) return state;
      const before = state;
      state = setSupplyRoute(state, sourceId, targetId);
      emit({
        atMs: state.elapsedMs,
        kind: 'supply-route',
        origin: 'player',
        factionId: 'player',
        data: { action: 'set', sourceId, targetId, accepted: state !== before },
      });
      return state;
    },
    removeSupplyRoute(sourceId: string) {
      if (!active()) return state;
      const before = state;
      state = removeSupplyRoute(state, sourceId);
      if (state !== before)
        emit({
          atMs: state.elapsedMs,
          kind: 'supply-route',
          origin: 'player',
          factionId: 'player',
          data: { action: 'removed', sourceId },
        });
      return state;
    },
    dispatch(sourceId: string, targetId: string) {
      return apply(
        { type: 'ground', sourceId, targetId, score: 0, kind: 'attack' },
        'player',
        'player',
      );
    },
    convert(cityId: string, type: CityType) {
      return apply({ type: 'convert', cityId, cityType: type, score: 0 }, 'player', 'player');
    },
    fly(sourceId: string, targetId: string) {
      return apply(
        { type: 'airlift', sourceId, targetId, score: 0, kind: 'attack' },
        'player',
        'player',
      );
    },
    reserveAiDecision(factionId: FactionId, config: AiConfig) {
      if (!active()) return false;
      const deadline = state.aiDecisionDeadlines[factionId] ?? config.initialDelayMs;
      if (state.elapsedMs < deadline) return false;
      const nextDeadline = state.elapsedMs + config.decisionIntervalMs;
      state = {
        ...state,
        aiDecisionDeadlines: { ...state.aiDecisionDeadlines, [factionId]: nextDeadline },
        ...(factionId === 'enemy' ? { aiNextDecisionMs: nextDeadline } : {}),
      };
      return true;
    },
    acceptFactionPlans(factionId: FactionId, plans: FactionPlans) {
      if (
        !active() ||
        !state.rules.factions[factionId] ||
        !isFactionPlans(plans, new Set(state.territories.map((city) => city.id)), state.elapsedMs)
      )
        return state;
      for (const event of planTransitions(
        state.aiPlans?.[factionId],
        plans,
        state.elapsedMs,
        factionId,
      ))
        emit(event);
      state = { ...state, aiPlans: { ...state.aiPlans, [factionId]: plans } };
      return state;
    },
    applyFactionAction(action: AiAction, factionId: FactionId, decisionId?: string) {
      return apply(action, factionId, 'ai', decisionId);
    },
    dispatchFaction(sourceId: string, targetId: string, factionId: FactionId) {
      return apply(
        { type: 'ground', sourceId, targetId, score: 0, kind: 'attack' },
        factionId,
        'ai',
      );
    },
  };
}
