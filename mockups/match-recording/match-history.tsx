import { useState } from 'react';
import { ActionIcon, Button, Group, Modal, Stack, Text, Textarea } from '@mantine/core';
import { IconArrowLeft, IconHistory, IconPlayerPlay, IconShare, IconTrash } from '@tabler/icons-react';

export interface MatchEntry { id: string; date: string; result: string; duration: string; note: string; incomplete?: boolean; sent?: boolean }
export const sampleMatches: MatchEntry[] = [
  { id: 'travel-3', date: 'Today, 14:32', result: 'Victory', duration: '06:42', note: 'Taking the bridge early made the difference.' },
  { id: 'travel-2', date: 'Today, 14:18', result: 'Defeat', duration: '08:15', note: 'Felt decided when I lost the airfield.' },
  { id: 'travel-1', date: 'Yesterday, 18:07', result: 'Victory', duration: '05:39', note: '' },
];
export function exportExamples(matches: MatchEntry[]) {
  const file = { format: 'dotfield.matches.mockup', schemaVersion: 1, warning: 'UI fixtures only. No real gameplay was recorded.', matches };
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'dotfield-MOCKUP-matches.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function HistoryHome({ onHistory, onPlay, count }: { onHistory: () => void; onPlay: () => void; count: number }) {
  return <section className="history-home"><header><strong>dotfield</strong><ActionIcon aria-label="Match history" variant="subtle" color="#267c72" size={44} onClick={onHistory}><IconHistory size={22}/></ActionIcon></header><div className="home-opening"><h1>Ready to play?</h1><Button color="#267c72" size="lg" leftSection={<IconPlayerPlay size={20}/>} onClick={onPlay}>Play</Button><Button variant="subtle" color="#53645a" onClick={onHistory}>History ({count})</Button></div></section>;
}
export function MatchHistory({ matches, onChange, onBack, storageWarning }: { matches: MatchEntry[]; onChange: (matches: MatchEntry[]) => void; onBack: () => void; storageWarning: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [showSent,setShowSent] = useState(false);
  const [pendingSent,setPendingSent] = useState<string[]>([]);
  const visible = matches.filter(match=>!!match.sent===showSent);
  const entry = matches.find(match => match.id === selected);
  function exportMatches(entries: MatchEntry[]) {
    try { exportExamples(entries); setPendingSent(entries.map(entry=>entry.id)); setFeedback('Did the file reach your Mac?'); }
    catch { setFeedback('Export failed. Your logs are still here. Try again.'); }
  }
  return <section className="history-page">
    <header><ActionIcon variant="subtle" color="#53645a" size={44} aria-label="Back to Home" onClick={onBack}><IconArrowLeft size={22}/></ActionIcon><h1>History</h1><ActionIcon variant="subtle" color="#53645a" size={44} aria-label="Delete all logs" disabled={!matches.length} onClick={()=>setConfirmDelete(true)}><IconTrash size={20}/></ActionIcon></header>
    {storageWarning && <Text size="sm" c="#a34834" role="alert" mb="md">Storage nearly full. Export your logs, then delete them to free space.</Text>}
    <Button fullWidth size="md" color="#267c72" leftSection={<IconShare size={19}/>} disabled={!visible.length} onClick={()=>exportMatches(visible)}>Export all{visible.length ? ` (${visible.length})` : ''}</Button>
    <Group justify="space-between" mt="md"><Button size="compact-sm" variant={!showSent?'light':'subtle'} color="#267c72" onClick={()=>setShowSent(false)}>Unsent ({matches.filter(match=>!match.sent).length})</Button><Button size="compact-sm" variant={showSent?'light':'subtle'} color="#53645a" onClick={()=>setShowSent(true)}>Sent ({matches.filter(match=>match.sent).length})</Button></Group>
    {feedback && <Text size="xs" role="status" mt="sm">{feedback}</Text>}
    {!!pendingSent.length && <Group mt="sm"><Button size="xs" color="#267c72" onClick={()=>{onChange(matches.map(match=>pendingSent.includes(match.id)?{...match,sent:true}:match));setPendingSent([]);setFeedback('Moved to Sent.');}}>Mark as sent</Button><Button size="xs" variant="subtle" color="#53645a" onClick={()=>{setPendingSent([]);setFeedback('Logs kept unsent.');}}>Keep unsent</Button></Group>}
    <div className="match-list">{visible.map(match=><button key={match.id} className="match-row" onClick={()=>setSelected(match.id)}><div className="match-row-top"><strong className={match.result==='Defeat'?'loss':''}>{match.result}</strong><span>{match.duration}</span></div><div className="match-date">{match.date}{match.incomplete ? ' / Partial log' : ''}</div>{match.note && <p>{match.note}</p>}</button>)}</div>
    {!visible.length && <Text ta="center" c="dimmed" size="sm" py="xl">{showSent?'No sent matches':'No unsent matches'}</Text>}
    <Modal opened={!!entry} onClose={()=>setSelected(null)} title={entry?.result ?? 'Match'} centered size={380}>
      {entry && <Stack><Text size="sm" c="dimmed">{entry.date} / {entry.duration}</Text>{entry.incomplete && <Text c="#a34834" size="sm">This log is incomplete.</Text>}<Textarea label="Note" minRows={3} autosize value={entry.note} placeholder="What stood out?" onChange={event=>{const value=event.currentTarget.value;onChange(matches.map(match=>match.id===entry.id?{...match,note:value}:match));}}/><Button color="#267c72" leftSection={<IconShare size={18}/>} onClick={()=>{exportMatches([entry]);setSelected(null);}}>Export</Button></Stack>}
    </Modal>
    <Modal opened={confirmDelete} onClose={()=>setConfirmDelete(false)} title="Delete all logs?" centered size={360}><Text size="sm">This removes every saved log from this device. Export first if you want to keep them.</Text><Group mt="lg" justify="flex-end"><Button variant="default" onClick={()=>setConfirmDelete(false)}>Cancel</Button><Button color="red" onClick={()=>{onChange([]);setConfirmDelete(false);setFeedback('');}}>Delete all</Button></Group></Modal>
  </section>;
}
