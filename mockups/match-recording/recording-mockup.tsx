import { useState } from 'react';
import { ActionIcon, Button, Group, Modal, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconDownload, IconHome, IconPlayerPause, IconPlayerPlay, IconPlayerStop, IconRefresh, IconShare } from '@tabler/icons-react';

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
  const view = new URLSearchParams(location.search).get('state') ?? 'recording';
  const finished = view === 'victory' || view === 'defeat';
  const [status,setStatus] = useState(view==='stopped' ? 'stopped' : view==='error' ? 'interrupted' : finished ? 'finished' : 'recording');
  const [sheet,setSheet] = useState(view==='export');
  const [stopConfirm,setStopConfirm] = useState(false);
  const [navigation,setNavigation] = useState(false);
  const [paused,setPaused] = useState(false);
  const [note,setNote] = useState('');
  const [anchor,setAnchor] = useState('02:18');
  const [exported,setExported] = useState(false);
  const [exportError,setExportError] = useState(false);
  const [notice,setNotice] = useState('');
  function exportFixture() {
    try {
      const fixture={format:'dotfield.match.mockup',schemaVersion:1,warning:'UI fixture only. No real gameplay was recorded. Not a complete contract example.',matchId:'example-match',coverage:{status,endMs:138000,complete:false},notes:note?[{gameTime:anchor,text:note}]:[]};
      const url=URL.createObjectURL(new Blob([JSON.stringify(fixture,null,2)],{type:'application/json'}));
      const a=document.createElement('a'); a.href=url; a.download='dotfield-MOCKUP-only.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); setExported(true); setExportError(false);
    } catch { setExportError(true); }
  }
  return <main className="stage">
    <div className="prototype-label">Recording controls / mockup</div>
    <section className="game">
      <header><strong>dotfield</strong><span>02:18</span><Group gap={4}>
        <ActionIcon size={40} color="#303030" radius="xl" aria-label={paused?'Resume game':'Pause game'} onClick={()=>setPaused(!paused)}>{paused?<IconPlayerPlay size={18}/>:<IconPlayerPause size={18}/>}</ActionIcon>
      </Group></header>
      <div className="field-wrap"><Battlefield/>{(finished || paused) && <div className="game-overlay"><h1>{finished ? view==='victory'?'Victory':'Defeat':'Paused'}</h1>{!finished && <Button color="#267c72" onClick={()=>setPaused(false)}>Resume</Button>}</div>}</div>
      <footer>
        <div className="recording-strip" role="group" aria-label="Match recording controls">
          <button className="recording-status" onClick={()=>setSheet(true)} aria-label={`Recording ${status}. Open export`}>
            <span className={`status-dot ${status}`}/><span role="status">{status==='recording'?'Recording':status==='finished'?'Match recorded':status==='interrupted'?'Recording interrupted':'Recording stopped'}</span>
          </button>
          <Group gap={2} wrap="nowrap">
            {status==='recording' && <ActionIcon variant="subtle" color="#53645a" size={44} aria-label="Stop recording" onClick={()=>setStopConfirm(true)}><IconPlayerStop size={18}/></ActionIcon>}
            <ActionIcon variant="subtle" color="#267c72" size={44} aria-label="Export match" onClick={()=>setSheet(true)}><IconShare size={20}/></ActionIcon>
          </Group>
        </div>
        <div className="navigation"><span>Local only</span><Group gap={4}><ActionIcon variant="default" radius="xl" size={40} aria-label="Restart match" onClick={()=>setNavigation(true)}><IconRefresh size={18}/></ActionIcon><ActionIcon variant="default" radius="xl" size={40} aria-label="Home" onClick={()=>setNavigation(true)}><IconHome size={18}/></ActionIcon></Group></div>
      </footer>
    </section>
    <nav className="review-states" aria-label="Mockup review states">{['recording','export','stopped','victory','defeat','error'].map(s=><a key={s} href={`?state=${s}`} aria-current={view===s?'page':undefined}>{s}</a>)}</nav>
    {notice && <Text size="xs" role="status">{notice}</Text>}
    <Modal opened={sheet} onClose={()=>setSheet(false)} title="Export match" centered size={380} closeButtonProps={{'aria-label':'Close export'}}>
      <Stack gap="md">
        <div className="export-summary"><strong>{finished ? view==='victory'?'Victory':'Defeat':'Match in progress'}</strong><span>02:18 / {status==='recording'?'Recording continues':status==='finished'?'Complete match':'Partial recording'}</span></div>
        {status==='interrupted' && <Text size="sm" c="#a34834" role="alert">Local storage is full. Recording stopped at 02:18. Export the recoverable log.</Text>}
        <Textarea label="Note (optional)" placeholder="Felt decided when I lost the bridge…" autosize minRows={3} value={note} onChange={e=>setNote(e.currentTarget.value)}/>
        {note && <TextInput label="At game time" value={anchor} onChange={e=>setAnchor(e.currentTarget.value)} placeholder="mm:ss"/>}
        <Text size="xs" c="dimmed">Mockup: exports an example file only. In the game, Export will open sharing or download JSON.</Text>
        <Button size="md" color="#267c72" leftSection={<IconDownload size={18}/>} onClick={exportFixture}>Export JSON</Button>
        {exported && <Text size="sm" role="status">Example download requested. No match data was recorded.</Text>}
        {exportError && <Text size="sm" c="red" role="alert">Export failed. Try again; your note is still here.</Text>}
      </Stack>
    </Modal>
    <Modal opened={stopConfirm} onClose={()=>setStopConfirm(false)} title="Stop recording?" centered size={360}>
      <Text size="sm">The match keeps playing. You can export the log so far, but recording cannot resume for this match.</Text>
      <Group mt="lg" justify="flex-end"><Button variant="default" onClick={()=>setStopConfirm(false)}>Cancel</Button><Button color="#a34834" onClick={()=>{setStatus('stopped');setStopConfirm(false);}}>Stop recording</Button></Group>
    </Modal>
    <Modal opened={navigation} onClose={()=>setNavigation(false)} title="Keep this match log?" centered size={360}>
      <Stack><Text size="sm">Export before leaving, or discard the local log.</Text><Button color="#267c72" onClick={()=>{setNavigation(false);setSheet(true);}}>Export first</Button><Button color="red" variant="light" onClick={()=>{setNavigation(false);setNotice('Mockup: log discarded. Navigation is simulated.');}}>Discard log and leave</Button><Button variant="default" onClick={()=>setNavigation(false)}>Cancel</Button></Stack>
    </Modal>
  </main>;
}
