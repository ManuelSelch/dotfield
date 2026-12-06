import { useState } from 'react';
import { ActionIcon, Badge, Button, SegmentedControl } from '@mantine/core';
import { IconArrowLeft, IconArrowRight, IconArrowUpRight, IconCheck, IconClock, IconFlag, IconPlayerPlay, IconRefresh, IconSwords } from '@tabler/icons-react';
import { Battlefield } from './battlefield';
import { scenarios, type Scenario } from './scenarios';

const stages=['Opening','Decision','Consequence'];
function initialState() {
  const query=new URLSearchParams(location.search);
  const scenario=scenarios.find(s=>s.id===query.get('scenario'))??scenarios[0];
  return {scenario,stage:Math.max(0,stages.indexOf(query.get('stage')??'Opening')),plan:query.get('plan')==='1'?1:0};
}
export function ScenarioStudy() {
  const [view,setView]=useState(initialState);
  const {scenario,stage,plan}=view;
  function change(patch: Partial<typeof view>) {
    const next={...view,...patch};setView(next);
    const query=new URLSearchParams({study:'scenarios',scenario:next.scenario.id,stage:stages[next.stage],plan:String(next.plan)});
    history.replaceState(null,'','?'+query.toString());
  }
  function select(scenario:Scenario) {change({scenario,stage:0,plan:0});}
  return <main className="workbench">
    <header className="app-header">
      <a className="brand" href="./"><span className="brand-mark"><i/><i/><i/></span>dotfield</a>
      <div className="header-right"><Badge variant="outline" color="gray" radius="sm">Concept study 01</Badge><span className="desktop-only">Tactical challenges</span></div>
    </header>
    <div className="workspace">
      <nav className="scenario-nav" aria-label="Scenario concepts">
        <div className="nav-heading"><span className="eyebrow">CHALLENGES</span><span className="muted">05</span></div>
        <div className="scenario-list">{scenarios.map((s,i)=><button key={s.id} className={'scenario-link '+(s.id===scenario.id?'active':'')} aria-pressed={s.id===scenario.id} onClick={()=>select(s)}>
          <span className="scenario-number">0{i+1}</span><span className="scenario-name"><strong>{s.title}</strong><small>{s.verb}</small></span><IconArrowUpRight size={17} stroke={1.5}/>
        </button>)}</div>
        <div className="nav-foot"><span className="eyebrow">SAME CONTROLS.</span><p>A different problem<br/>on every field.</p></div>
      </nav>
      <section className="concept">
        <div className="concept-header"><div><div className="eyebrow">0{scenarios.indexOf(scenario)+1} / FIELD STUDY</div><h1>{scenario.title}</h1></div><div className="duration"><IconClock size={16}/>{scenario.duration}</div></div>
        <div className="concept-body">
          <section className="field-column" aria-label="Battlefield preview">
            <div className="field-topline"><span><span className="live-dot"/>{stages[stage]}</span><ActionIcon aria-label="Reset to opening" variant="subtle" color="gray" onClick={()=>change({stage:0})}><IconRefresh size={17}/></ActionIcon></div>
            <div className="field-frame"><Battlefield scenario={scenario} plan={plan} stage={stage}/>{scenario.id==='race'&&<div className="relay-hud"><span className="relay-score you">{stage===2&&plan===0?'18':'0'}<small>YOU</small></span><span className="relay-target">/ 60s</span><span className="relay-score them">{stage===2&&plan===1?'18':'0'}<small>ENEMY</small></span></div>}</div>
            <div className="field-legend"><span><i className="you"/>You</span><span><i className="them"/>Enemy</span>{scenario.id==='third-party'&&<span><i className="rival"/>Rival</span>}<span><i className="neutral"/>Neutral</span></div>
          </section>
          <aside className="brief">
            <div className="objective"><IconFlag size={19} stroke={1.6}/><div><span className="eyebrow">THE OBJECTIVE</span><h2>{scenario.objective}</h2></div></div>
            <p className="premise">{scenario.premise}</p>
            <div className="decision-heading"><IconSwords size={17} stroke={1.5}/><span className="eyebrow">CHOOSE AN APPROACH</span></div>
            <div className="plan-options">{scenario.plans.map((p,i)=><button key={p.label} className={'plan-option '+(plan===i?'selected':'')} aria-pressed={plan===i} onClick={()=>change({plan:i,stage:1})}><span className="plan-letter">{i===0?'A':'B'}</span><strong>{p.label}</strong>{plan===i?<IconCheck size={17}/>:<IconArrowRight size={17}/>}</button>)}</div>
            <div className="tradeoff" aria-live="polite"><span className="eyebrow">{stage===2?'THE TRADE-OFF':'THE QUESTION'}</span><h3>{scenario.plans[plan].question}</h3>{stage===2&&<p>{scenario.plans[plan].consequence}</p>}</div>
            <div className="brief-footer"><Button fullWidth size="md" radius="xl" rightSection={stage===2?<IconRefresh size={17}/>:<IconPlayerPlay size={17}/>} onClick={()=>change({stage:stage===2?0:stage+1})}>{stage===0?'Explore the decision':stage===1?'See the trade-off':'Try another approach'}</Button><span className="simulation-label">Illustrative snapshots, not a live match</span></div>
          </aside>
        </div>
        <footer className="timeline"><ActionIcon aria-label="Previous snapshot" variant="subtle" color="gray" disabled={stage===0} onClick={()=>change({stage:stage-1})}><IconArrowLeft size={18}/></ActionIcon><SegmentedControl aria-label="Snapshot" value={String(stage)} onChange={value=>change({stage:Number(value)})} data={stages.map((label,i)=>({label,value:String(i)}))}/><ActionIcon aria-label="Next snapshot" variant="subtle" color="gray" disabled={stage===2} onClick={()=>change({stage:stage+1})}><IconArrowRight size={18}/></ActionIcon></footer>
      </section>
    </div>
    <footer className="review-footer"><span>MOCKUP / REVISION 01</span><p>{scenario.note}</p></footer>
  </main>;
}
