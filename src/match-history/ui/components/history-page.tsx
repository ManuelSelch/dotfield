import { ActionIcon, Button, Group, Modal, Stack, Text, Textarea } from '@mantine/core';
import { IconArrowLeft, IconShare, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';

import type { MatchLog } from '@/match-history/domain/match-log';

export function matchTitle(log: MatchLog) {
  return log.result?.status === 'victory'
    ? 'Victory'
    : log.result?.status === 'defeat'
      ? 'Defeat'
      : log.result?.status === 'draw'
        ? 'Draw'
        : log.coverage.status === 'recording'
          ? 'In progress'
          : 'Interrupted';
}
export function matchDuration(log: MatchLog) {
  const seconds = Math.floor(log.coverage.endMs / 1000);
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
interface Props {
  logs: readonly MatchLog[];
  warning: string;
  busy: boolean;
  feedback: string;
  pending: boolean;
  onBack: () => void;
  onExport: (ids: string[]) => void;
  onNote: (id: string, text: string) => void;
  onSent: () => void;
  onKeep: () => void;
  onDelete: () => void;
}
export function HistoryPage({
  logs,
  warning,
  busy,
  feedback,
  pending,
  onBack,
  onExport,
  onNote,
  onSent,
  onKeep,
  onDelete,
}: Props) {
  const [sent, setSent] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const visible = logs.filter((log) => log.sent === sent);
  const entry = logs.find((log) => log.matchId === selected);
  return (
    <section className="match-history" aria-label="Match history">
      <header className="match-history__header">
        <ActionIcon
          aria-label="Back to Home"
          variant="subtle"
          color="#53645a"
          size={44}
          onClick={onBack}
        >
          <IconArrowLeft size={22} />
        </ActionIcon>
        <h2>History</h2>
        <ActionIcon
          aria-label="Delete all logs"
          size={44}
          variant="subtle"
          color="#53645a"
          disabled={!logs.length || busy}
          onClick={() => setConfirmDelete(true)}
        >
          <IconTrash size={20} />
        </ActionIcon>
      </header>
      {warning && (
        <Text size="sm" c="#a34834" role="alert" mb="md">
          {warning}
        </Text>
      )}
      <Button
        fullWidth
        size="md"
        color="#267c72"
        leftSection={<IconShare size={19} />}
        disabled={!visible.length || busy}
        onClick={() => onExport(visible.map((log) => log.matchId))}
      >
        Export all{visible.length ? ` (${visible.length})` : ''}
      </Button>
      <Group justify="space-between" mt="md">
        <Button
          size="compact-sm"
          variant={!sent ? 'light' : 'subtle'}
          color="#267c72"
          aria-pressed={!sent}
          onClick={() => setSent(false)}
        >
          Unsent ({logs.filter((log) => !log.sent).length})
        </Button>
        <Button
          size="compact-sm"
          variant={sent ? 'light' : 'subtle'}
          color="#53645a"
          aria-pressed={sent}
          onClick={() => setSent(true)}
        >
          Sent ({logs.filter((log) => log.sent).length})
        </Button>
      </Group>
      {feedback && (
        <Text size="sm" role="status" mt="sm">
          {feedback}
        </Text>
      )}
      {pending && (
        <Group mt="sm">
          <Button size="xs" color="#267c72" onClick={onSent}>
            Mark as sent
          </Button>
          <Button size="xs" variant="subtle" color="#53645a" onClick={onKeep}>
            Keep unsent
          </Button>
        </Group>
      )}
      <div className="match-history__list">
        {visible.map((log) => (
          <button
            key={log.matchId}
            className="match-history__row"
            onClick={() => setSelected(log.matchId)}
          >
            <div className="match-history__row-top">
              <strong className={log.result?.status === 'defeat' ? 'match-history__loss' : ''}>
                {matchTitle(log)}
              </strong>
              <span>{matchDuration(log)}</span>
            </div>
            <div className="match-history__date">
              {new Date(log.startedAt).toLocaleString()}
              {!log.coverage.complete ? ' / Partial log' : ''}
            </div>
            {log.notes[0]?.text && <p>{log.notes[0].text}</p>}
          </button>
        ))}
      </div>
      {!visible.length && (
        <Text ta="center" c="dimmed" size="sm" py="xl">
          {sent ? 'No sent matches' : 'No unsent matches'}
        </Text>
      )}
      <Modal
        opened={!!entry}
        onClose={() => setSelected(null)}
        title={entry ? matchTitle(entry) : 'Match'}
        centered
        size={380}
      >
        {entry && (
          <Stack>
            <Text size="sm" c="dimmed">
              {new Date(entry.startedAt).toLocaleString()} / {matchDuration(entry)}
            </Text>
            {!entry.coverage.complete && (
              <Text c="#a34834" size="sm">
                This log is incomplete.
              </Text>
            )}
            <Textarea
              label="Note"
              autosize
              minRows={3}
              maxLength={4000}
              value={entry.notes[0]?.text ?? ''}
              placeholder="What stood out?"
              onChange={(event) => onNote(entry.matchId, event.currentTarget.value)}
            />
            <Button
              color="#267c72"
              disabled={busy}
              leftSection={<IconShare size={18} />}
              onClick={() => {
                setSelected(null);
                onExport([entry.matchId]);
              }}
            >
              Export
            </Button>
          </Stack>
        )}
      </Modal>
      <Modal
        opened={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete all logs?"
        centered
        size={360}
      >
        <Text size="sm">
          This removes every saved log, including Sent, from this device. Export first if you want
          to keep them.
        </Text>
        <Group mt="lg" justify="flex-end">
          <Button variant="default" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button
            color="red"
            onClick={() => {
              onDelete();
              setConfirmDelete(false);
            }}
          >
            Delete all
          </Button>
        </Group>
      </Modal>
    </section>
  );
}
