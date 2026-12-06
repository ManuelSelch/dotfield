import { useState } from 'react';
import { ActionIcon, Button, Group, Modal, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconDownload, IconHome, IconPlayerPause, IconPlayerPlay, IconRefresh, IconShare } from '@tabler/icons-react';

import { HistoryHome, MatchHistory, sampleMatches, type MatchEntry } from './match-history';

const cities = [
  [19,18,42,'player'],[51,12,16,'neutral'],[81,22,38,'enemy'],
  [33,37,24,'player'],[67,43,12,'enemy'],[15,61,61,'player'],
  [47,62,8,'neutral'],[84,67,46,'enemy'],[37,84,29,'player'],[68,88,31,'enemy'],
] as const;
function Battlefield() {
  return <div className="battlefield" aria-label="Illustrative battlefield, not a playable match">
    <svg viewBox="0 0 360 480" aria-hidden="true">
      <path d="M-20 240 Q95 170 180 250 T390 220" fill="none" stroke="#bfd5d0" strokeWidth="25"/>
      <path d="M-20 240 Q95 170 180 250 T390 220" fill="none" stroke="#d8e6e1" strokeWidth="12"/>
      <path d="M116 214 L130 245 M122 212 L136 243" stroke="#7f8e7c" strokeWidth="5"/>
      <path d="M68 90 L119 180 M55 293 L130 400 M292 110 L242 206" stroke="#267c7270" strokeWidth="2" strokeDasharray="3 8"/>
      {[0,1,2,3,4,5].map(i=><circle key={i} cx={69+i*6} cy={97+i*10} r="2.5" fill="#267c72"/>)}
    </svg>
    {cities.map(([x,y,n,owner],i)=><div key={i} className={`city ${owner}`} style={{left:x+'%',top:y+'%'}}><span>{n}</span>{i===3 && <small>↗</small>}{i===5 && <small>＋</small>}</div>)}
  </div>;
}
export function RecordingMockup() {
  const initialView = new URLSearchParams(location.search).get('state') ?? 'home';
  const [view,setView] = useState(initialView);
  const [matches,setMatches] = useState<MatchEntry[]>(initialView==='empty'?[]:sampleMatches);
  function updateResultNote(value: string) {
    setNote(value);
    setMatches(previous=>{
      const entry = {id:'current-result',date:'Today, 14:45',result:view==='victory'?'Victory':'Defeat',duration:'02:18',note:value};
      return previous.some(match=>match.id===entry.id)?previous.map(match=>match.id===entry.id?entry:match):[entry,...previous];
    });
  }
  function leaveResult(next: string) {
    if (finished) updateResultNote(note);
    setView(next); setPaused(false);
  }
  const finished = view === 'victory' || view === 'defeat';
  const status = view==='error' ? 'interrupted' : finished ? 'finished' : 'recording';
  const [sheet,setSheet] = useState(view==='export');
  const [paused,setPaused] = useState(false);
  const [note,setNote] = useState('');
  const [anchor,setAnchor] = useState('02:18');
  const [exported,setExported] = useState(false);
  const [exportError,setExportError] = useState(false);
  function exportFixture() {
    try {
      const fixture={format:'dotfield.match.mockup',schemaVersion:1,warning:'UI fixture only. No real gameplay was recorded. Not a complete contract example.',matchId:'example-match',coverage:{status,endMs:138000,complete:false},notes:note?[{gameTime:anchor,text:note}]:[]};
      const url=URL.createObjectURL(new Blob([JSON.stringify(fixture,null,2)],{type:'application/json'}));
      const a=document.createElement('a'); a.href=url; a.download='dotfield-MOCKUP-only.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); setExported(true); setExportError(false);
    } catch { setExportError(true); }
  }
  return <main className="stage">
    <div className="prototype-label">Match export / mockup</div>
    {view==='home' ? <HistoryHome onHistory={()=>setView('history')} onPlay={()=>{setView('recording');setNote('');}} count={matches.length}/> : ['history','empty','storage'].includes(view) ? <MatchHistory matches={matches} onChange={setMatches} onBack={()=>setView('home')} storageWarning={view==='storage'}/> : <section className="game">
      <header><strong>dotfield</strong><span>02:18</span><Group gap={4}>
        <ActionIcon size={40} color="#303030" radius="xl" aria-label={paused?'Resume game':'Pause game'} onClick={()=>setPaused(!paused)}>{paused?<IconPlayerPlay size={18}/>:<IconPlayerPause size={18}/>}</ActionIcon>
      </Group></header>
      <div className="field-wrap"><Battlefield/>{(finished || paused) && <div className="game-overlay"><h1>{finished ? view==='victory'?'Victory':'Defeat':'Paused'}</h1>{finished ? <div className="result-note"><Textarea label="Note" placeholder="What stood out?" autosize minRows={3} value={note} onChange={event=>updateResultNote(event.currentTarget.value)}/><Group mt="lg" justify="center"><ActionIcon aria-label="Play again" size={48} radius="xl" color="#267c72" onClick={()=>{leaveResult('recording');setNote('');}}><IconRefresh size={20}/></ActionIcon><ActionIcon aria-label="Home" size={48} radius="xl" variant="default" onClick={()=>leaveResult('home')}><IconHome size={20}/></ActionIcon></Group></div> : <Button color="#267c72" onClick={()=>setPaused(false)}>Resume</Button>}</div>}</div>
      <footer>
        <div className="navigation"><ActionIcon variant="subtle" color="#267c72" size={44} aria-label="Share or export match log" onClick={()=>setSheet(true)}><IconShare size={20}/></ActionIcon><Group gap={4}><ActionIcon variant="default" radius="xl" size={40} aria-label="Restart match" onClick={()=>leaveResult('recording')}><IconRefresh size={18}/></ActionIcon><ActionIcon variant="default" radius="xl" size={40} aria-label="Home" onClick={()=>leaveResult('home')}><IconHome size={18}/></ActionIcon></Group></div>
      </footer>
    </section>}
    <nav className="review-states" aria-label="Mockup review states">{['home','history','victory','defeat','empty','storage','recording','export','error'].map(s=><a key={s} href={`?state=${s}`} aria-current={view===s?'page':undefined}>{s}</a>)}</nav>
    <Modal opened={sheet} onClose={()=>setSheet(false)} title="Export match" centered size={380} closeButtonProps={{'aria-label':'Close export'}}>
      <Stack gap="md">
        <div className="export-summary"><strong>{finished ? view==='victory'?'Victory':'Defeat':'Match in progress'}</strong></div>
        {status==='interrupted' && <Text size="sm" c="#a34834" role="alert">Local storage is full. Log incomplete after 02:18. Export the available events.</Text>}
        <Textarea label="Note" placeholder="Felt decided when I lost the bridge…" autosize minRows={3} value={note} onChange={e=>setNote(e.currentTarget.value)}/>
        {note && <TextInput label="At game time" value={anchor} onChange={e=>setAnchor(e.currentTarget.value)} placeholder="mm:ss"/>}
        <Button size="md" color="#267c72" leftSection={<IconDownload size={18}/>} onClick={exportFixture}>Export</Button>
        {exported && <Text size="sm" role="status">Example download requested. No match data was recorded.</Text>}
        {exportError && <Text size="sm" c="red" role="alert">Export failed. Try again; your note is still here.</Text>}
      </Stack>
    </Modal>
  </main>;
}
