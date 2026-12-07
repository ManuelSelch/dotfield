import { Textarea } from '@mantine/core';
import { useSyncExternalStore } from 'react';

import type { HistoryStore } from '@/match-history/app/history-store';
import '@/match-history/ui/history.css';

export function ResultNote({ store }: { store: HistoryStore }) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const log = snapshot.logs.find((item) => item.matchId === snapshot.activeId);
  return log ? (
    <div className="match-result-note">
      <Textarea
        label="Note"
        autosize
        minRows={2}
        maxRows={4}
        maxLength={4000}
        placeholder="What stood out?"
        value={log.notes[0]?.text ?? ''}
        onChange={(event) => store.note(log.matchId, event.currentTarget.value)}
      />
    </div>
  ) : null;
}
