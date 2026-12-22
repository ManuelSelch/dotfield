import { describe, expect, it, vi } from 'vitest';

import { createWorkloadSampler } from './workload';

function setup() {
  let time = 0;
  const publish = vi.fn();
  const sampler = createWorkloadSampler(publish, () => time);
  return { sampler, publish, at: (now: number) => (time = now) };
}

describe('match workload sampler', () => {
  it('reports work per second by source after a full window and publishes at most once a second', () => {
    const { sampler, publish, at } = setup();
    sampler.setActive(true);
    at(25);
    const start = sampler.sampleStart();
    at(45);
    sampler.sampleEnd('board', start);
    sampler.record('simulation', 100, 160);
    sampler.record('worker', 100, 500);

    at(9_999);
    sampler.update();
    expect(publish.mock.calls).toEqual([[null]]);

    at(10_000);
    sampler.update();
    expect(publish).toHaveBeenLastCalledWith({ board: 2, simulation: 6, worker: 40 });
    at(10_999);
    sampler.update();
    expect(publish).toHaveBeenCalledTimes(2);
  });

  it('counts only overlap with the latest ten seconds, not worker reply delay', () => {
    const { sampler, publish, at } = setup();
    sampler.setActive(true);
    sampler.record('board', 5, 25);
    sampler.record('worker', 900, 1_300);

    at(11_000);
    sampler.update();
    expect(publish).toHaveBeenLastCalledWith({ board: 0, simulation: 0, worker: 30 });
  });

  it('freezes when inactive and discards old samples after a pause or visibility gap', () => {
    const { sampler, publish, at } = setup();
    sampler.setActive(true);
    sampler.record('simulation', 1, 21);
    at(10_000);
    sampler.update();
    sampler.setActive(false);

    at(100_000);
    sampler.record('worker', 10_010, 10_400);
    sampler.update();
    expect(publish).toHaveBeenCalledTimes(2);
    expect(sampler.sampleStart()).toBeUndefined();

    sampler.setActive(true);
    expect(publish).toHaveBeenLastCalledWith(null);
    at(110_000);
    sampler.update();
    expect(publish).toHaveBeenLastCalledWith({ board: 0, simulation: 0, worker: 0 });
  });
});
