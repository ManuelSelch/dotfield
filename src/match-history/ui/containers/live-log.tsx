import { ActionIcon, Button, Group, Modal, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconDownload, IconShare } from '@tabler/icons-react';
import { useState, useSyncExternalStore } from 'react';

import type { HistoryStore } from '@/match-history/app/history-store';
import { browserSharePlatform, shareLogs } from '@/match-history/infra/share-logs';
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
export function LiveLogControls({
  store,
  onCheckpoint,
}: {
  store: HistoryStore;
  onCheckpoint: () => void;
}) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [anchor, setAnchor] = useState('00:00');
  const validAnchor = /^\d+:[0-5]\d$/.test(anchor);
  const anchorMs = validAnchor
    ? (Number(anchor.split(':')[0]) * 60 + Number(anchor.split(':')[1])) * 1000
    : null;
  const log = snapshot.logs.find((item) => item.matchId === snapshot.activeId);
  async function exportLog() {
    onCheckpoint();
    const id = store.getSnapshot().activeId;
    if (!id) return;
    setBusy(true);
    try {
      const result = await shareLogs(store.selection([id]), browserSharePlatform());
      setFeedback(
        result === 'cancelled'
          ? 'Sharing canceled. Log kept.'
          : 'Export requested. Log kept in History.',
      );
    } catch {
      setFeedback('Export failed. Your log is still here. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="match-log-actions">
      <ActionIcon
        size={44}
        variant="subtle"
        color="#267c72"
        aria-label="Share or export match log"
        onClick={() => {
          onCheckpoint();
          const current = store.getSnapshot();
          const entry = current.logs.find((item) => item.matchId === current.activeId);
          const seconds = Math.floor((entry?.notes[0]?.atMs ?? entry?.coverage.endMs ?? 0) / 1000);
          setAnchor(
            `${Math.floor(seconds / 60)
              .toString()
              .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`,
          );
          setOpened(true);
          setFeedback('');
        }}
      >
        <IconShare size={20} />
      </ActionIcon>
      {snapshot.warning && (
        <span className="match-log-warning" role="alert">
          {snapshot.warning}
        </span>
      )}
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title="Export match"
        centered
        size={380}
      >
        <Stack>
          {snapshot.warning && (
            <Text size="sm" c="#a34834" role="alert">
              {snapshot.warning}
            </Text>
          )}
          <Textarea
            label="Note"
            autosize
            minRows={3}
            maxLength={4000}
            value={log?.notes[0]?.text ?? ''}
            onChange={(event) => {
              if (log) store.note(log.matchId, event.currentTarget.value, anchorMs);
            }}
          />
          {log?.notes[0]?.text && (
            <TextInput
              label="At game time"
              value={anchor}
              error={!validAnchor ? 'Use mm:ss' : undefined}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setAnchor(value);
                if (log && /^\d+:[0-5]\d$/.test(value))
                  store.note(
                    log.matchId,
                    log.notes[0].text,
                    (Number(value.split(':')[0]) * 60 + Number(value.split(':')[1])) * 1000,
                  );
              }}
            />
          )}
          <Group>
            <Button
              size="md"
              color="#267c72"
              disabled={!log || busy || (!!log.notes[0]?.text && !validAnchor)}
              leftSection={<IconDownload size={18} />}
              onClick={exportLog}
            >
              Export
            </Button>
          </Group>
          {feedback && (
            <Text size="sm" role="status">
              {feedback}
            </Text>
          )}
        </Stack>
      </Modal>
    </div>
  );
}
