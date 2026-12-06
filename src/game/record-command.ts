import type { AiAction } from './ai/actions';
import type { GameEventSink } from './events';
import type { SimulationState } from './types';

export function recordCommand(
  before: SimulationState,
  after: SimulationState,
  action: AiAction,
  factionId: string,
  origin: 'player' | 'ai',
  commandId: string,
  emit: GameEventSink,
  decisionId?: string,
  inactive = false,
) {
  const target =
    action.type === 'convert'
      ? undefined
      : before.territories.find((city) => city.id === action.targetId);
  const mission = !target
    ? null
    : target.owner === 'neutral'
      ? 'expand'
      : target.owner === factionId
        ? 'reinforce'
        : 'attack';
  const loggedAction =
    origin === 'ai'
      ? action
      : action.type === 'convert'
        ? { type: action.type, cityId: action.cityId, cityType: action.cityType }
        : { type: action.type, sourceId: action.sourceId, targetId: action.targetId };
  const created = after.transfers.filter((t) => t.id >= before.nextTransferId);
  emit({
    atMs: after.elapsedMs,
    kind: 'command',
    origin,
    factionId,
    data: {
      commandId,
      decisionId: decisionId ?? null,
      action: loggedAction,
      mission,
      accepted: after !== before,
      reason: after !== before ? null : inactive ? 'session-inactive' : 'rules-rejected',
      transferIds: created.map((t) => t.id),
      replacedTransferIds: before.transfers
        .filter((t) => !after.transfers.some((next) => next.id === t.id))
        .map((t) => t.id),
      tripId:
        after.nextAircraftTripId !== before.nextAircraftTripId
          ? (before.nextAircraftTripId ?? 1)
          : null,
    },
  });
  for (const transfer of created.filter((t) => t.elapsedMs >= 0))
    emit({
      atMs: after.elapsedMs,
      kind: 'departure',
      origin: 'simulation',
      factionId,
      data: {
        transferId: transfer.id,
        commandId,
        sourceId: transfer.sourceId,
        targetId: transfer.targetId,
        units: transfer.units,
      },
    });
  if (action.type === 'convert' && before !== after)
    emit({
      atMs: after.elapsedMs,
      kind: 'conversion',
      origin: 'simulation',
      factionId,
      data: {
        commandId,
        cityId: action.cityId,
        cityType: action.cityType,
        previousType:
          before.territories.find((c) => c.id === action.cityId)?.cityType ?? 'production',
        cost:
          (before.territories.find((c) => c.id === action.cityId)?.units ?? 0) -
          (after.territories.find((c) => c.id === action.cityId)?.units ?? 0),
      },
    });
}
