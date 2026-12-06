import { IconPlayerPause, IconRoute, IconTrash } from '@tabler/icons-react';

export interface RouteControlProps {
  status: 'active' | 'manual' | 'lost' | 'blocked' | null;
  onClick: () => void;
}

export function RouteControl({ status, onClick }: RouteControlProps) {
  return (
    <button
      type="button"
      className="relative flex h-12 w-11 shrink-0 flex-col items-center justify-center gap-0.5"
      aria-label={status ? 'Remove supply route' : 'Create supply route'}
      onClick={onClick}
    >
      <span className="relative inline-flex" aria-hidden="true">
        <IconRoute size={22} />
        {status && (
          <IconTrash
            size={12}
            className="absolute -right-1 -bottom-1 rounded bg-[#fcfcf8] ring-2 ring-[#fcfcf8]"
          />
        )}
      </span>
      {status && status !== 'active' && <IconPlayerPause size={10} aria-hidden="true" />}
    </button>
  );
}
