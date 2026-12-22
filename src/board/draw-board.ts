import { connectedTerritoryIds } from '@/game/connected-territories';
import { shieldRechargeSource } from '@/game/features/network-shields';
import { drawSupplyRoutes } from '@/game/supply-routes/ui/components/draw-routes';
import type { SimulationState } from '@/game/types';

import type { DragSelection } from './drag';
import { drawAircraft } from './draw-aircraft';
import { drawArtilleryCoverage, drawArtilleryShots } from './draw-artillery';
import { drawCaptureShields } from './draw-capture-shields';
import { drawCityFeatures } from './draw-city-features';
import { drawDefenderBorders } from './draw-defender-borders';
import { drawDrag } from './draw-drag';
import { drawMountains } from './draw-mountains';
import { drawRelay } from './draw-relay';
import { drawRiver } from './draw-river';
import { drawTerritoryBackgrounds, drawTerritoryCounters } from './draw-territories';
import { drawTransfers } from './draw-transfers';
import { createRegionCache } from './regions/cache';
import { drawRegions } from './regions/draw-regions';

export { hasAircraftAnimation } from './draw-aircraft';

const regionCaches = new WeakMap<HTMLCanvasElement, ReturnType<typeof createRegionCache>>();
const connectivityCaches = new WeakMap<
  HTMLCanvasElement,
  {
    key: string;
    river: SimulationState['river'];
    rules: SimulationState['rules'];
    ids: ReadonlySet<string>;
    networks: ReadonlyMap<string, ReadonlySet<string>>;
    shieldCapacities: ReadonlyMap<string, number>;
  }
>();
const MAX_BUSY_PIXEL_RATIO = 2;
const BUSY_TRANSFER_THRESHOLD = 12;

function renderPixelRatio(pixelRatio: number, transferCount: number) {
  return transferCount > BUSY_TRANSFER_THRESHOLD
    ? Math.min(pixelRatio, MAX_BUSY_PIXEL_RATIO)
    : pixelRatio;
}

export function drawBoard(
  canvas: HTMLCanvasElement,
  state: SimulationState,
  width: number,
  height: number,
  pixelRatio: number,
  selection: DragSelection | null = null,
  air = false,
  selectedCityId?: string,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx || width <= 0 || height <= 0) return;
  // High-DPI phones multiply every filled pixel. Preserve sharpness normally, but
  // lower the backing resolution during large battles to keep the RAF responsive.
  const renderRatio = renderPixelRatio(pixelRatio, state.transfers.length);
  const backingWidth = Math.round(width * renderRatio);
  const backingHeight = Math.round(height * renderRatio);
  if (canvas.width !== backingWidth) canvas.width = backingWidth;
  if (canvas.height !== backingHeight) canvas.height = backingHeight;
  ctx.setTransform(renderRatio, 0, 0, renderRatio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  let getRegions = regionCaches.get(canvas);
  if (!getRegions) {
    getRegions = createRegionCache();
    regionCaches.set(canvas, getRegions);
  }
  const homesKey = Object.entries(state.homeCityIds ?? {})
    .map(([id, home]) => `${id}:${home}`)
    .join('|');
  const ownershipKey = `${homesKey}|${state.territories.map((city) => `${city.id}:${city.owner}:${city.cityType ?? 'production'}:${city.x}:${city.y}`).join('|')}`;
  let connectivity = connectivityCaches.get(canvas);
  if (
    !connectivity ||
    connectivity.key !== ownershipKey ||
    connectivity.river !== state.river ||
    connectivity.rules !== state.rules
  ) {
    const networks = new Map<string, ReadonlySet<string>>();
    for (const factionId of Object.keys(state.rules.factions))
      if (state.rules.factions[factionId].connectedDefense)
        networks.set(
          factionId,
          connectedTerritoryIds(
            state.territories,
            factionId,
            state.homeCityIds?.[factionId],
            state.river,
          ),
        );

    connectivity = {
      key: ownershipKey,
      river: state.river,
      rules: state.rules,
      ids: networks.get('player') ?? new Set(),
      networks,
      shieldCapacities: new Map(
        state.territories.map((city) => [city.id, shieldRechargeSource(state, city.id).capacity]),
      ),
    };
    connectivityCaches.set(canvas, connectivity);
  }
  drawRegions(
    ctx,
    state.territories,
    getRegions(state.territories, width, height, state.river),
    selection,
    state.river,
    state.terrain,
    connectivity.ids,
    air,
  );
  ctx.fillStyle = '#c4cec2';
  ctx.globalAlpha = 0.5;
  const dotRadius = 0.7;
  ctx.beginPath();
  for (let x = 12; x < width; x += 24)
    for (let y = 12; y < height; y += 24) {
      ctx.moveTo(x + dotRadius, y);
      ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
    }
  ctx.fill();

  ctx.globalAlpha = 1;
  drawRiver(ctx, state.territories, state.river, width, height);
  drawMountains(ctx, state.terrain, width, height);
  drawDefenderBorders(ctx, state.territories, width, height, state.river);
  drawArtilleryCoverage(ctx, state, width, height);
  drawRelay(ctx, state, width, height);
  drawSupplyRoutes(ctx, state, width, height, selectedCityId);
  drawTerritoryBackgrounds(ctx, state, width, height);
  drawTransfers(ctx, state, width, height);
  drawAircraft(
    ctx,
    state,
    width,
    height,
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  drawTerritoryCounters(ctx, state, width, height);
  drawCaptureShields(
    ctx,
    state,
    width,
    height,
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  drawCityFeatures(ctx, state, width, height, connectivity.networks, connectivity.shieldCapacities);
  drawArtilleryShots(
    ctx,
    state,
    width,
    height,
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  drawDrag(ctx, state.territories, selection, width, height, state.river, state.terrain, air);
}
