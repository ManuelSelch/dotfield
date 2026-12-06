import { useState } from 'react';
import { Badge } from '@mantine/core';
import { IconArrowUpRight, IconArrowBackUp, IconFlag, IconRoute, IconSwords, IconUsersGroup } from '@tabler/icons-react';
import { RetreatExperiment, OccupationExperiment, FlankExperiment, ControlExperiment } from './experiments';
import { CaptureExperiment, ManeuverExperiment, MovingControlExperiment, RolesExperiment } from './revised-experiments';
import { CityRolesExperiment } from './city-roles';

const ideas=[
  {id:'roles',title:'Troop roles',tag:'Composition matters',icon:IconUsersGroup,component:RolesExperiment,baseline:'Troops trade one for one.',change:'Composition changes exchange rates.',question:'Does choosing roles change your plan, or just add a counter-picking chore?'},
  {id:'flanking',title:'Flanking & morale',tag:'Now with counterplay',icon:IconRoute,component:ManeuverExperiment,baseline:'A larger army wins by casualties.',change:'A threatened army can lose morale and withdraw.',question:'Does maneuver matter when the defender is allowed to cover its flank?'},
  {id:'control',title:'Multi-Relay',tag:'Now with travel',icon:IconSwords,component:MovingControlExperiment,baseline:'Hold one Relay.',change:'Hold two of three; redeploying takes time.',question:'Does the response window create a useful choice against a stronger opponent?'},
  {id:'occupation',title:'Occupation',tag:'Full capture sequence',icon:IconFlag,component:CaptureExperiment,baseline:'Ownership changes when attackers overcome defenders.',change:'Win the fight, then hold troops there to secure ownership.',question:'Does leaving a capture force matter, or only slow the same conquest?'},
  {id:'retreat',title:'Fight & retreat',tag:'Reference / small change',icon:IconArrowBackUp,component:RetreatExperiment,baseline:'Launched troops cannot withdraw.',change:'An engaged force can retreat with survivors.',question:'Does preserving survivors create useful decisions elsewhere?'}
];
const original=[
  {id:'retreat',title:'Fight & retreat',tag:'Original sketch',icon:IconArrowBackUp,component:RetreatExperiment,baseline:'Launched troops cannot withdraw.',change:'Preserve survivors.',question:'Would retreat create a useful choice?'},
  {id:'occupation',title:'Occupation',tag:'Original sketch',icon:IconFlag,component:OccupationExperiment,baseline:'Instant ownership after combat.',change:'Hold an occupation force.',question:'Does occupation change the strategy?'},
  {id:'flanking',title:'Flanking & morale',tag:'Original sketch',icon:IconRoute,component:FlankExperiment,baseline:'Casualty-based combat.',change:'Lose morale from a second direction.',question:'Does flanking change the strategy?'},
  {id:'control',title:'Distributed control',tag:'Original sketch',icon:IconSwords,component:ControlExperiment,baseline:'One Relay.',change:'Two of three points score.',question:'Does distribution change the strategy?'}
];
export function App(){
  const revision=new URLSearchParams(location.search).get('revision');
  const legacy=revision==='1';
  const previous=revision==='2';
  const latest=ideas.map(idea=>idea.id==='roles'?{...idea,tag:'Single-type cities',component:CityRolesExperiment,baseline:'Changing type required clearing the city.',change:'Re-equip in place. Friendly arrivals never require evacuation.',question:'Should the city or its incoming reinforcements decide the role? Is re-equipping too easy?'}:idea);
  const options=legacy?original:previous?ideas:latest;
  const [id,setId]=useState(()=>new URLSearchParams(location.search).get('idea')??(legacy?'retreat':'roles'));
  const idea=options.find(idea=>idea.id===id)??options[0];
  const Demo=idea.component;
  function select(id:string){setId(id);history.replaceState(null,'','?'+new URLSearchParams({...(legacy||previous?{revision:revision!}:{}),idea:id}));}
  return <main className="lab">
    <header className="app-header"><a href="./" className="brand"><span className="brand-mark"><i/><i/><i/></span>dotfield</a><div className="header-links"><a href={legacy?'./':previous?'?revision=1':'?revision=2&idea=roles'}>{legacy?'Latest study':previous?'First sketches':'Earlier combat test'} <IconArrowUpRight size={14}/></a><Badge color="gray" variant="outline" radius="sm">Combat lab / {legacy?'01':previous?'02':'03'}</Badge></div></header>
    <div className="workspace"><nav className="ideas" aria-label="Combat concepts"><div className="nav-heading"><span className="eyebrow">{legacy?'FIRST SKETCHES':'RULE EXPERIMENTS'}</span><span>{legacy?'04':'05'}</span></div><div className="idea-list">{options.map((item,index)=><button key={item.id} className={'idea '+(item.id===idea.id?'selected':'')} onClick={()=>select(item.id)} aria-pressed={item.id===idea.id}><item.icon size={20} stroke={1.4}/><span><strong>{item.title}</strong><small>{item.tag}</small></span><span className="number">0{index+1}</span></button>)}</div><div className="nav-note"><span className="eyebrow">NO ATTACK TAX.</span><p>Change what<br/>an army can do.</p></div></nav>
    <section className="study"><div className="study-header"><div><span className="eyebrow">INTERACTIVE RULE SKETCH</span><h1>{idea.title}</h1></div><span className="toy-badge">Not the game</span></div><div className="rule-difference"><div><span>BEFORE</span><p>{idea.baseline}</p></div><div><span>EXPERIMENT</span><p>{idea.change}</p></div></div><Demo key={(legacy?'original-':previous?'previous-':'latest-')+idea.id}/><div className="review-question"><span className="eyebrow">THE DESIGN QUESTION</span><p>{idea.question}</p></div></section></div>
    <footer className="footer"><span>MOCKUP / REVISION {legacy?'01':previous?'02':'03'}</span><p>Deterministic toy rules. No production code, attack penalties or staging caps.</p></footer>
  </main>;
}
