import { useEffect, useState } from 'react';
import { ActionIcon, Badge, Button, Progress, SegmentedControl } from '@mantine/core';
import { IconPlayerPlay, IconPlayerPause, IconRefresh, IconArrowRight, IconX, IconArrowUpRight, IconPlayerSkipForward } from '@tabler/icons-react';
import { Field,roleIcons } from './field';
import {newBattle,sendArmy,chooseRole,tickBattle,armyTotal,legalTargets,names,counters,multiplier,type Battle,type Role} from './model';

export function App(){
  const initialOpponent=new URLSearchParams(location.search).get('opponent')==='hold'?'hold':'reactive';
  const [state,setState]=useState(()=>newBattle(initialOpponent));
  const [running,setRunning]=useState(false);
  const [selected,setSelected]=useState<string|null>('west');
  const [targeting,setTargeting]=useState(false);
  const [fraction,setFraction]=useState('half');
  const [feedback,setFeedback]=useState('Select a supply city, then choose a linked target.');
  const city=state.cities.find(c=>c.id===selected);
  const owned=city?.owner==='player';
  const amount=city?Math.max(0,fraction==='all'?city.units-1:Math.floor((city.units-1)/2)):0;
  const targets=city?legalTargets(state,city.id):[];
  const ended=state.outcome!=='playing';
  useEffect(()=>{
    if(!running||ended)return;
    const timer=window.setInterval(()=>{if(!document.hidden)setState(s=>tickBattle(s));},1000);
    return ()=>window.clearInterval(timer);
  },[running,ended]);
  useEffect(()=>{
    const visibility=()=>{if(document.hidden){setRunning(false);setTargeting(false);}};
    document.addEventListener('visibilitychange',visibility);
    return ()=>document.removeEventListener('visibilitychange',visibility);
  },[]);
  useEffect(()=>{if(!owned||city?.rearm||ended)setTargeting(false);},[owned,city?.rearm,ended]);
  function reset(opponent:Battle['opponent']=state.opponent){
    setState(newBattle(opponent));setRunning(false);setSelected('west');setTargeting(false);
    setFeedback('New opening. Choose your first move, then press Play.');
    const query=new URLSearchParams({opponent});history.replaceState(null,'','?'+query);
  }
  function dispatch(target:string){
    if(!city||!owned)return;
    const next=sendArmy(state,city.id,target,amount,'player');
    if(next===state){setFeedback('Cannot send: choose a linked city, keep one troop, and finish re-equipping first.');return;}
    setState(next);setTargeting(false);setFeedback(next.events[0]);
  }
  function select(id:string){
    if(targeting&&id!==selected){dispatch(id);return;}
    setSelected(id);setTargeting(false);setFeedback('');
  }
  return <main className="battle-app">
    <header className="app-header"><a href="./" className="brand"><span className="brand-symbol"><i/><i/><i/></span>dotfield</a><div className="header-right"><a href="../combat-lab/?idea=roles">Role studies <IconArrowUpRight size={14}/></a><Badge color="gray" variant="outline" radius="sm">Playable experiment</Badge></div></header>
    <div className="battle-heading"><div><span className="eyebrow">ARRIVALS DECIDE</span><h1>Two approaches.</h1></div><div className="army-totals"><span className="your-total">{armyTotal(state,'player')}<small>YOU</small></span><span className="enemy-total">{armyTotal(state,'enemy')}<small>ENEMY</small></span></div></div>
    <div className="battle-layout">
      <section className="board-column">
        <div className="board-top"><span className="time">{Math.floor(state.time/60).toString().padStart(2,'0')}:{(state.time%60).toString().padStart(2,'0')}</span><span>{ended?state.outcome==='victory'?'Victory':'Defeat':running?'Live':'Paused — orders allowed'}</span><div className="play-controls"><ActionIcon aria-label={running?'Pause':'Play'} variant="filled" radius="xl" color="teal" disabled={ended} onClick={()=>{setRunning(!running);}}>{running?<IconPlayerPause size={17}/>:<IconPlayerPlay size={17}/>}</ActionIcon><ActionIcon aria-label="Advance one second" variant="subtle" color="gray" disabled={ended||running} onClick={()=>setState(s=>tickBattle(s))}><IconPlayerSkipForward size={18}/></ActionIcon><ActionIcon aria-label="Restart experiment" variant="subtle" color="gray" onClick={()=>reset()}><IconRefresh size={18}/></ActionIcon></div></div>
        <Field state={state} selected={selected} targets={targeting?targets:[]} onCity={select}/>
        {ended&&<div className="outcome" role="status"><strong>{state.outcome==='victory'?'Victory':'Defeat'}</strong><Button variant="light" radius="xl" onClick={()=>reset()}>Try again</Button></div>}
        <p className="board-help">{targeting?'Choose a highlighted city.':'Select a city to inspect or command. Dotted lines are legal routes.'}</p>
      </section>
      <aside className="control-panel">
        <div className="selection-heading"><div><span className="eyebrow">{owned?'YOUR CITY':'INSPECT CITY'}</span><h2>{city?.name??'Choose a city'}</h2></div>{city&&<div className={'selection-count '+city.owner}><strong>{city.units}</strong><span>{names[city.role]}</span></div>}</div>
        {owned&&city?<><div className="role-picker" role="group" aria-label="Production role">{(['guard','ranged','raider'] as Role[]).map(role=>{const Icon=roleIcons[role];return <button key={role} disabled={!!city.rearm||ended} aria-pressed={(city.rearm?.role??city.role)===role} className={(city.rearm?.role??city.role)===role?'active':''} onClick={()=>{setState(s=>chooseRole(s,city.id,role,'player'));setTargeting(false);}}><Icon size={22} stroke={1.5}/><strong>{names[role]}</strong><small>beats {names[counters[role]]}</small></button>;})}</div>
          {city.rearm?<div className="conversion"><span>{names[city.role]} <IconArrowRight size={12}/> {names[city.rearm.role]} <strong>{city.rearm.left}s</strong></span><Progress value={(6-city.rearm.left)/6*100} size="xs"/><p>Current role defends until ready. Dispatch is locked.</p></div>:<p className="production">Producing {names[city.role]} <strong>{city.units<50?'+1/s':'At cap'}</strong></p>}
          <div className="dispatch-box"><div className="dispatch-title"><span className="eyebrow">SEND TROOPS</span><strong>{amount}</strong></div><SegmentedControl fullWidth aria-label="Dispatch amount" value={fraction} onChange={setFraction} data={[{value:'half',label:'Half'},{value:'all',label:'All but one'}]}/><Button fullWidth mt="sm" radius="xl" disabled={!!city.rearm||amount<1||ended} variant={targeting?'outline':'filled'} rightSection={targeting?<IconX size={15}/>:<IconArrowRight size={16}/>} onClick={()=>setTargeting(!targeting)}>{targeting?'Cancel targeting':'Choose target'}</Button></div>
          <div className="target-list">{targets.map(id=>{const target=state.cities.find(c=>c.id===id)!,factor=multiplier(city.role,target.role);return <button key={id} disabled={!!city.rearm||amount<1||ended} onClick={()=>dispatch(id)}><span>{target.name}</span><small className={target.owner==='player'?'friendly':factor>1?'good':factor<1?'bad':''}>{target.owner==='player'?target.rearm?'reinforce / keeps current change':target.role===city.role?'reinforce':names[city.role]+' re-equips city':factor===2?'favorable 2:1':factor===.5?'unfavorable 1:2':'equal 1:1'}</small><IconArrowRight size={14}/></button>;})}</div>
        </>:<p className="production">Enemy cities use the same role and arrival rules. Select one of your cities to send an attack.</p>}
        <p className="feedback" aria-live="polite">{feedback}</p>
        <section className="opponent"><span className="eyebrow">OPPONENT</span><SegmentedControl fullWidth aria-label="Opponent behavior" value={state.opponent} onChange={value=>reset(value==='hold'?'hold':'reactive')} data={[{value:'reactive',label:'Responds'},{value:'hold',label:'Holds position'}]}/><p>Changing this restarts the match. Both sides produce troops.</p></section>
        <details className="rules"><summary>Rules of this experiment</summary><ul><li>Conquer every enemy city and launched force.</li><li>Guards beat Raiders; Raiders beat Ranged; Ranged beat Guards.</li><li>A favorable attacker removes 2 defenders per troop; unfavorable removes 1 per 2. Equal trades 1:1. Combat resolves on arrival.</li><li>Friendly arrivals reinforce and start a 6s whole-city change. A running change cannot be overwritten or reset.</li><li>Troops traveling keep their departure role. New troops use the current city role until conversion completes.</li><li>Re-equipping cities still produce and defend, but cannot dispatch. Production stops at 50; reinforcements can exceed it.</li><li>Route-limited dispatch leaves one troop. No collisions or batch launches in this prototype.</li></ul></details>
        <section className="events"><span className="eyebrow">FIELD LOG</span><ol>{state.events.slice(0,4).map((event,i)=><li key={state.time+'-'+i}>{event}</li>)}</ol></section>
      </aside>
    </div>
    <footer><span>MOCKUP / REVISION 01</span><p>One map, experimental counters, lightweight opponent. No claim of balanced gameplay.</p></footer>
  </main>;
}
