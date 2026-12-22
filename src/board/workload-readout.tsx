import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

import type { createWorkloadStore } from './workload';

const metrics = [
  { source: 'board', short: 'Board', label: 'Board render' },
  { source: 'simulation', short: 'Sim', label: 'Simulation' },
  { source: 'worker', short: 'AI', label: 'AI worker' },
] as const;

export function WorkloadReadout({
  store,
  paused,
}: {
  store: ReturnType<typeof createWorkloadStore>;
  paused: boolean;
}) {
  const rates = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setTarget(document.getElementById('game-workload-slot')), []);
  if (!target) return null;

  const status = paused ? 'Paused' : !rates ? 'Collecting' : null;
  return createPortal(
    <section
      aria-label="Match workload"
      className="flex h-8 min-w-[154px] flex-col justify-center rounded-lg border border-solid border-[#dfe5dc] bg-white px-1.5 leading-tight text-ink tabular-nums"
    >
      <dl className="m-0 grid grid-cols-3 gap-[5px]">
        {metrics.map(({ source, short, label }) => (
          <div className="flex items-baseline justify-center gap-[3px]" key={source}>
            <dt className="text-[10px] text-[#526459]">
              <span aria-hidden="true">{short}</span>
              <span className="sr-only">{label}</span>
            </dt>
            <dd className="m-0 min-w-[2ch] text-xs font-bold">
              {rates ? Math.round(rates[source]) : '—'}
              {rates && <span className="sr-only"> milliseconds per second</span>}
            </dd>
          </div>
        ))}
      </dl>
      {status && (
        <span className="mt-0.5 block text-center text-[10px] text-[#526459]">{status}</span>
      )}
    </section>,
    target,
  );
}
