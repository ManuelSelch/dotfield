const WINDOW_MS = 10_000;
const PUBLISH_INTERVAL_MS = 1_000;

type Source = 'board' | 'simulation' | 'worker';
export type WorkloadRates = Readonly<Record<Source, number>>;

type Sample = { source: Source; start: number; end: number };

// Keep the once-a-second refresh local to the diagnostic readout.
export function createWorkloadStore() {
  let snapshot: WorkloadRates | null = null;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    publish(rates: WorkloadRates | null) {
      if (snapshot === rates) return;
      snapshot = rates;
      for (const listener of listeners) listener();
    },
  };
}

export function createWorkloadSampler(
  publish: (rates: WorkloadRates | null) => void,
  now = () => performance.now(),
) {
  let samples: Sample[] = [];
  let activeSince: number | null = null;
  let nextPublish = Infinity;

  function record(source: Source, start: number, end: number) {
    if (activeSince === null || start < activeSince || end <= start) return;
    samples.push({ source, start, end });
  }

  return {
    setActive(active: boolean) {
      if (active === (activeSince !== null)) return;
      if (!active) {
        activeSince = null;
        samples = [];
        return;
      }
      activeSince = now();
      nextPublish = activeSince + WINDOW_MS;
      publish(null);
    },
    sampleStart() {
      return activeSince === null ? undefined : now();
    },
    sampleEnd(source: Source, start: number | undefined) {
      if (start !== undefined) record(source, start, now());
    },
    record,
    update() {
      if (activeSince === null) return;
      const end = now();
      if (end < nextPublish) return;
      const start = end - WINDOW_MS;
      const rates = { board: 0, simulation: 0, worker: 0 };
      samples = samples.filter((sample) => {
        if (sample.end <= start) return false;
        const overlap = Math.min(end, sample.end) - Math.max(start, sample.start);
        if (overlap > 0) rates[sample.source] += overlap;
        return true;
      });
      const seconds = WINDOW_MS / 1_000;
      nextPublish = end + PUBLISH_INTERVAL_MS;
      publish({
        board: rates.board / seconds,
        simulation: rates.simulation / seconds,
        worker: rates.worker / seconds,
      });
    },
  };
}
