import { useState, useSyncExternalStore } from 'react';

import type { HistoryStore } from '@/match-history/app/history-store';
import type { ExportSelection } from '@/match-history/domain/match-log';
import { browserSharePlatform, shareLogs } from '@/match-history/infra/share-logs';
import { HistoryPage } from '@/match-history/ui/components/history-page';
import '@/match-history/ui/history.css';

export function HistoryScreen({ store, onBack }: { store: HistoryStore; onBack: () => void }) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [pending, setPending] = useState<ExportSelection | null>(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  async function exportMatches(ids: string[]) {
    const selection = store.selection(ids);
    setPending(null);
    setBusy(true);
    setFeedback('');
    try {
      const result = await shareLogs(selection, browserSharePlatform());
      if (result === 'cancelled') {
        setFeedback('Sharing canceled. Logs kept unsent.');
        return;
      }
      setPending(selection);
      setFeedback('Did the file reach your Mac?');
    } catch {
      setFeedback('Export failed. Your logs are still here. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <HistoryPage
      logs={snapshot.logs}
      warning={snapshot.warning}
      busy={busy}
      feedback={feedback}
      pending={!!pending}
      onBack={onBack}
      onExport={exportMatches}
      onNote={(id, text) => store.note(id, text)}
      onSent={() => {
        if (pending) store.markSent(pending);
        setPending(null);
        setFeedback('Exported revisions moved to Sent. Any newer changes remain unsent.');
      }}
      onKeep={() => {
        setPending(null);
        setFeedback('Logs kept unsent.');
      }}
      onDelete={() => {
        store.removeAll();
        setPending(null);
        setFeedback('');
      }}
    />
  );
}
