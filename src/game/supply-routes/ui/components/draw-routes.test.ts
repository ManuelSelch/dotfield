import { expect, it, vi } from 'vitest';

import { createSimulation } from '@/game/state';
import { setSupplyRoute } from '@/game/supply-routes/domain/routes';

import { drawSupplyRoutes } from './draw-routes';

it('draws a thin selected blue route with a separate solid direction chevron', () => {
  const state = setSupplyRoute(
    createSimulation([
      { id: 'a', owner: 'player', units: 30, x: 50, y: 350 },
      { id: 'b', owner: 'player', units: 10, x: 150, y: 350 },
      { id: 'foe', owner: 'enemy', units: 30, x: 50, y: 50 },
    ]),
    'a',
    'b',
  );
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    strokeStyle: '',
    lineWidth: 0,
    globalAlpha: 1,
  };

  drawSupplyRoutes(ctx as unknown as CanvasRenderingContext2D, state, 360, 480, 'a');

  expect(ctx.strokeStyle).toBe('#467da8');
  expect(ctx.lineWidth).toBe(1.2);
  expect(ctx.setLineDash.mock.calls).toEqual([[[5, 4]], [[]]]);
  expect(ctx.stroke).toHaveBeenCalledTimes(2);
  expect(ctx.lineTo.mock.calls).toEqual([
    [126, 350],
    [126, 350],
    [121, 353],
  ]);
  drawSupplyRoutes(ctx as unknown as CanvasRenderingContext2D, state, 360, 480);
  expect(ctx.strokeStyle).toBe('#83988b');
});
