import type { SimulationState } from './types';

/** Optional live-session telemetry. Forecast callers never supply a sink. */
export interface GameEvent {
  atMs: number;
  kind: string;
  origin: 'player' | 'ai' | 'simulation' | 'recorder';
  factionId: string | null;
  data: Record<string, unknown>;
}
export type GameEventSink = (event: GameEvent) => void;
export interface SessionObserver {
  start: (state: SimulationState, restored: boolean, restart?: boolean) => void;
  event: GameEventSink;
}
