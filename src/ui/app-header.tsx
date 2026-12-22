import { Title } from '@mantine/core';
import type { ReactNode } from 'react';

export function AppHeader({
  children,
  workloadEnabled = false,
}: {
  children?: ReactNode;
  workloadEnabled?: boolean;
}) {
  return (
    <header
      className={`shrink-0 items-center pb-2 ${
        workloadEnabled
          ? '@container grid grid-cols-[1fr_auto_1fr] gap-1'
          : 'flex justify-between gap-3'
      }`}
    >
      <div className={`flex items-center gap-1 ${workloadEnabled ? 'min-w-max' : 'min-w-0'}`}>
        <Title
          order={1}
          className={`app-logo m-0 flex items-center gap-[9px] text-[24px] leading-[1.2] font-[650] tracking-[-1px] text-ink ${workloadEnabled ? '@max-[400px]:hidden' : ''}`}
        >
          <span
            className="size-[11px] rounded-full bg-player shadow-[0_0_0_4px_#e2ebe3]"
            aria-hidden="true"
          />
          dotfield
        </Title>
        <div id="game-controls-slot" className="flex items-center gap-8" />
      </div>
      {workloadEnabled && <div id="game-workload-slot" />}
      <div
        className={`flex items-center justify-self-end ${
          workloadEnabled ? 'flex-wrap justify-end gap-x-3' : 'gap-3'
        }`}
      >
        <div id="game-pause-slot" className="flex items-center" />
        {children}
      </div>
    </header>
  );
}
