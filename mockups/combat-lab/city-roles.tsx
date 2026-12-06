import { useState } from 'react';
import { ActionIcon, Button, Progress, SegmentedControl, Select } from '@mantine/core';
import { IconShield, IconBow, IconBolt, IconArrowRight, IconX } from '@tabler/icons-react';
import { Arena, type Node } from './arena';
import { Experiment, Steps } from './experiments';
import {
  newCityRoles,rearmCity,cancelRearm,sendReinforcement,tickCityRoles,armyCount,matchup,
  roleNames,REARM_SECONDS,TRAVEL_SECONDS,type TroopRole,type ArrivalRule
} from './city-role-model';

const roleOptions=[
  {id:'guard' as const,name:'Guards',icon:IconShield,beats:'Raiders'},
  {id:'ranged' as const,name:'Ranged',icon:IconBow,beats:'Guards'},
  {id:'raider' as const,name:'Raiders',icon:IconBolt,beats:'Ranged'}
];
const positions:Record<string,{x:number;y:number}>={bridge:{x:180,y:220},west:{x:80,y:385},east:{x:285,y:385}};
function TroopMark({role,x,y}:{role:TroopRole;x:number;y:number}){
  if(role==='guard')return <rect x={x-2.5} y={y-2.5} width="5" height="5" rx=".7" fill="#267c72"/>;
  if(role==='ranged')return <path d={'M'+x+' '+(y-3)+' l3 5 h-6Z'} fill="#267c72"/>;
  return <path d={'M'+x+' '+(y-3.5)+' l3.5 3.5 l-3.5 3.5 l-3.5 -3.5Z'} fill="#267c72"/>;
}
export function CityRolesExperiment(){
  const [state,setState]=useState(()=>newCityRoles(new URLSearchParams(location.search).get('arrival')==='arrival'?'arrival':'city'));
  const [selected,setSelected]=useState('bridge');
  const [source,setSource]=useState('east');
  const city=state.cities.find(c=>c.id===selected)!;
  const from=state.cities.find(c=>c.id===source)!;
  const job=city.rearm;
  const eventual=job?.to??city.role;
  const quality=matchup(city.role,'ranged');
  const nextQuality=matchup(eventual,'ranged');
  const nodes:Node[]=[
    {id:'north',x:180,y:65,owner:'enemy',units:36,label:'North / Ranged',troopRole:'ranged'},
    ...state.cities.map((c):Node=>({id:c.id,...positions[c.id],owner:'player',units:c.units,label:c.name+' / '+(c.rearm?c.rearm.remaining+'s → '+roleNames[c.rearm.to]:roleNames[c.role]),troopRole:c.role,progress:c.rearm?(1-c.rearm.remaining/REARM_SECONDS)*100:undefined}))
  ];
  function select(id:string){setSelected(id);if(source===id)setSource(state.cities.find(c=>c.id!==id)!.id);}
  function changeRule(rule:ArrivalRule){
    setState(newCityRoles(rule));setSelected('bridge');setSource('east');
    const query=new URLSearchParams(location.search);query.set('arrival',rule);history.replaceState(null,'','?'+query);
  }
  const joinsAs=city.role;
  const triggersRearm=state.rule==='arrival'&&from.role!==city.role&&!job;
  const afterArrival=job?.to??(triggersRearm?from.role:city.role);
  return <Experiment time={state.time} onReset={()=>{setState(newCityRoles(state.rule));setSelected('bridge');setSource('east');}} status="Select an owned city" board={<Arena nodes={nodes} selected={selected} onSelect={select} routes={state.transfers.map(t=>({from:t.source,to:t.target,owner:'player'}))} caption="Single-role cities. Select a city to re-equip its troops in place or send friendly reinforcements.">
    {state.transfers.map(t=>{
      const a=positions[t.source],b=positions[t.target],progress=(TRAVEL_SECONDS-t.remaining)/TRAVEL_SECONDS,x=a.x+(b.x-a.x)*progress,y=a.y+(b.y-a.y)*progress;
      return <g key={t.id} transform={'translate('+x+' '+y+')'} className="travel-marker"><rect x="-47" y="-16" width="94" height="31" rx="8" fill="#fafbf5" stroke="#b6cbb9"/>{[-10,0,10].map(offset=><TroopMark key={offset} role={t.role} x={offset-17} y={-2}/>)}<text x="15" y="2" textAnchor="middle" fill="#267c72" fontSize="10" fontWeight="600">{t.units}</text><text x="0" y="25" textAnchor="middle" fill="#667d60" fontSize="8">{roleNames[t.role]} / {t.remaining}s</text></g>;
    })}
  </Arena>}>
    <div className="city-heading"><div><span className="eyebrow">SELECTED CITY</span><h2>{city.name}</h2></div><div className="garrison-total"><strong>{city.units}</strong><span>{roleNames[city.role]}</span></div></div>
    <div className="role-picker" role="group" aria-label="City troop role">{roleOptions.map(option=><button key={option.id} className={eventual===option.id?'chosen':''} aria-pressed={eventual===option.id} disabled={!!job} onClick={()=>setState(s=>rearmCity(s,selected,option.id))}><option.icon size={22} stroke={1.5}/><strong>{option.name}</strong><span>beats {option.beats}</span></button>)}</div>
    {job?<div className="rearm-status" aria-live="polite"><div><span>{roleNames[city.role]} <IconArrowRight size={13}/> {roleNames[job.to]}</span><strong>{job.remaining}s</strong><ActionIcon aria-label="Cancel re-equipping" size="sm" variant="subtle" color="gray" onClick={()=>setState(s=>cancelRearm(s,selected))}><IconX size={14}/></ActionIcon></div><Progress value={(1-job.remaining/REARM_SECONDS)*100} size="xs" color="teal"/><p>All {city.units} stay. They keep their current role until ready.</p></div>:<p className="allocation-hint">Choose a role: the whole garrison re-equips in 6s. No evacuation.</p>}
    <div className="production-line"><span>Producing <strong>{roleNames[city.role]}</strong></span><span>{city.units<50?'+1/s':'At production cap'}</span></div>
    <div className="matchup-line" data-matchup={job?nextQuality:quality}><span>Against North's Ranged</span><strong>{quality}{job&&<> <IconArrowRight size={12}/> {nextQuality}</>}</strong></div>
    <section className="arrival-study"><span className="eyebrow">FRIENDLY REINFORCEMENTS</span><SegmentedControl fullWidth aria-label="Friendly arrival rule" value={state.rule} onChange={value=>changeRule(value==='arrival'?'arrival':'city')} data={[{value:'city',label:'City decides'},{value:'arrival',label:'Arrivals decide'}]}/><p className="allocation-hint">{state.rule==='city'?'Arrivals take the city’s role at arrival.':'Different arrivals trigger a whole-city role change.'} Changing this rule resets the example.</p>
      <Select label="From" aria-label="Reinforcement source" value={source} onChange={value=>{if(value)setSource(value);}} data={state.cities.filter(c=>c.id!==selected).map(c=>({value:c.id,label:c.name+' / '+c.units+' '+roleNames[c.role]}))} allowDeselect={false}/>
      <div className="arrival-preview"><span>12 {roleNames[from.role]}</span><IconArrowRight size={14}/><strong>join as {roleNames[joinsAs]}</strong></div>
      {(triggersRearm||job)&&<p className="arrival-followup">Then the whole garrison becomes {roleNames[afterArrival]}. {job?'The existing countdown continues.':'Re-equipping takes another 6s.'}</p>}
      <Button fullWidth radius="xl" variant="outline" disabled={!!from.rearm||from.units<13} onClick={()=>setState(s=>sendReinforcement(s,source,selected))}>Send 12 {roleNames[from.role]}</Button>
      {from.rearm&&<p className="allocation-hint">This source can send again after re-equipping.</p>}
    </section>
    <div className="decision-controls"><Steps onStep={seconds=>setState(s=>{for(let i=0;i<seconds;i++)s=tickCityRoles(s);return s;})}/></div>
    <div className="event-line" aria-live="polite">{state.lastEvent}</div>
    <div className="lab-total"><span>Total friendly troops, including travel</span><strong>{armyCount(state)}</strong></div>
    <p className="boundary">Equipment-based roles, not permanent unit identities. Friendly arrivals can change type without losses; that trade-off is intentional in this sketch. No mixed garrisons, combat or balance claims.</p>
  </Experiment>;
}
