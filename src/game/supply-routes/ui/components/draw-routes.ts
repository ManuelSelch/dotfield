import { screenPoint, fieldTransform } from '@/board/layout';
import type { SimulationState } from '@/game/types';

/** Thin directional routes behind troops/counters, selected outgoing route in blue. */
export function drawSupplyRoutes(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  width: number,
  height: number,
  selectedCityId?: string,
) {
  if (!state.supplyRoutes?.length) return;
  const { scale } = fieldTransform(width, height);
  ctx.save();
  for (const route of state.supplyRoutes) {
    const source = state.territories.find((city) => city.id === route.sourceId),
      target = state.territories.find((city) => city.id === route.targetId);
    if (!source || !target || source.owner !== 'player') continue;
    const a = screenPoint(source, width, height),
      b = screenPoint(target, width, height);
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    if (distance <= 48 * scale) continue;
    const dx = (b.x - a.x) / distance,
      dy = (b.y - a.y) / distance;
    const end = { x: b.x - dx * 24 * scale, y: b.y - dy * 24 * scale };
    const selected = selectedCityId === source.id;
    ctx.strokeStyle = selected ? '#467da8' : '#83988b';
    ctx.lineWidth = Math.max(0.7, (selected ? 1.2 : 0.8) * scale);
    ctx.globalAlpha = selected || route.status === 'active' ? 1 : 0.4;
    ctx.setLineDash(route.status === 'active' ? [5 * scale, 4 * scale] : [2 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.moveTo(a.x + dx * 23 * scale, a.y + dy * 23 * scale);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(end.x - (dx * 5 - dy * 3) * scale, end.y - (dy * 5 + dx * 3) * scale);
    ctx.lineTo(end.x, end.y);
    ctx.lineTo(end.x - (dx * 5 + dy * 3) * scale, end.y - (dy * 5 - dx * 3) * scale);
    ctx.stroke();
  }
  ctx.restore();
}
