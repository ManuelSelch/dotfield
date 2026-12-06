import { useState } from 'react';
import { ActionIcon, Badge, Button, SegmentedControl, Slider } from '@mantine/core';
import { IconArrowUpRight, IconFlask2, IconRefresh, IconArrowRight, IconBuildingFactory2, IconStack2 } from '@tabler/icons-react';
import { PressureMap } from './pressure-map';
import { pressureModel, rate, studies, type Mechanic } from './pressure-model';
import { ScenarioStudy } from './scenario-study';

interface Allocation { mechanic:Mechanic; proposed:boolean; west:number; east:number }
function initialAllocation(): Allocation {
  const params=new URLSearchParams(location.search);
  const number=(key:string)=>{const value=Number(params.get(key)??80);return Number.isFinite(value)?Math.min(120,Math.max(0,Math.round(value/10)*10)):80;};
  return {mechanic:studies.find(s=>s.id===params.get('mechanic'))?.id??'mobilization',proposed:params.get('rules')!=='current',west:number('west'),east:number('east')};
}
export function App() {
  const [input,setInput]=useState(initialAllocation);
  if(new URLSearchParams(location.search).get('study')==='scenarios') return <ScenarioStudy/>;
  const study=studies.find(s=>s.id===input.mechanic)!;
  const model=pressureModel(input);
  const current=pressureModel({...input,proposed:false});
  const proposed=pressureModel({...input,proposed:true});
  function change(patch:Partial<Allocation>) {
    const next={...input,...patch};setInput(next);
    history.replaceState(null,'','?'+new URLSearchParams({mechanic:next.mechanic,rules:next.proposed?'proposed':'current',west:String(next.west),east:String(next.east)}).toString());
  }
  return <main className="workbench pressure-study">
    <header className="app-header">
      <a className="brand" href="./"><span className="brand-mark"><i/><i/><i/></span>dotfield</a>
      <div className="header-right"><Badge variant="outline" color="gray" radius="sm">Rule study 02</Badge><a href="?study=scenarios" className="archive-link">Earlier scenarios <IconArrowUpRight size={14}/></a></div>
    </header>
    <div className="workspace">
      <nav className="scenario-nav" aria-label="Rule concepts">
        <div className="nav-heading"><span className="eyebrow">RULE EXPERIMENTS</span><span className="muted">03</span></div>
        <div className="scenario-list">{studies.map((s,i)=><button key={s.id} className={'scenario-link '+(s.id===study.id?'active':'')} aria-pressed={s.id===study.id} onClick={()=>change({mechanic:s.id})}><span className="scenario-number">0{i+1}</span><span className="scenario-name"><strong>{s.title}</strong><small>{s.subtitle}</small></span><IconArrowUpRight size={17} stroke={1.5}/></button>)}</div>
        <div className="study-premise"><IconFlask2 size={20} stroke={1.4}/><p>Same field.<br/>Same army.<br/><strong>Different cost.</strong></p><span>No new regional bonuses.</span></div>
      </nav>
      <section className="concept">
        <div className="concept-header"><div><div className="eyebrow">0{studies.indexOf(study)+1} / RULE EXPERIMENT</div><h1>{study.title}</h1></div><ActionIcon aria-label="Reset troop allocation" variant="subtle" color="gray" onClick={()=>change({west:80,east:80,proposed:true})}><IconRefresh size={19}/></ActionIcon></div>
        <div className="rule-switch"><SegmentedControl aria-label="Rules comparison" fullWidth value={input.proposed?'proposed':'current'} onChange={value=>change({proposed:value==='proposed'})} data={[{value:'current',label:'Current rules'},{value:'proposed',label:'Proposed rules'}]}/><span className="prototype-stamp">ILLUSTRATIVE MODEL</span></div>
        <div className="concept-body">
          <section className="field-column" aria-label="Two-front battlefield">
            <div className="army-comparison"><span><i className="you"/>Your mobile army <strong>240</strong></span><span><i className="them"/>Enemy <strong>120</strong></span></div>
            <div className="field-frame"><PressureMap model={model}/></div>
            <div className="reserve-strip"><IconStack2 size={16}/><span>Uncommitted reserve</span><strong>{model.reserve}</strong></div>
          </section>
          <aside className="brief rule-brief">
            <h2 className="study-question">{study.question}</h2>
            <div className="preset-row" role="group" aria-label="Allocation presets">
              <Button variant={input.west===120&&input.east===0?'light':'subtle'} size="compact-sm" onClick={()=>change({west:120,east:0})}>One front</Button>
              <Button variant={input.west===120&&input.east===120?'light':'subtle'} size="compact-sm" onClick={()=>change({west:120,east:120})}>Both fronts</Button>
              <Button variant={input.west===40&&input.east===40?'light':'subtle'} size="compact-sm" onClick={()=>change({west:40,east:40})}>Hold back</Button>
            </div>
            <div className="front-controls">{model.fronts.map(front=><section className="front-allocation" key={front.id}>
              <div className="allocation-heading"><label htmlFor={'allocate-'+front.id}>{front.id==='west'?'West':'East'} offensive</label><strong>{front.assigned}<small> troops</small></strong></div>
              <Slider id={'allocate-'+front.id} aria-label={(front.id==='west'?'West':'East')+' sustained offensive troops'} value={front.assigned} min={0} max={120} step={10} label={null} onChange={value=>change({[front.id]:value})} size="sm"/>
              <div className="allocation-readout"><span><b>{front.active}</b> active{model.capacity&&<> / <b>{front.staged}</b> staged</>}</span><span className={model.mobilization&&front.assigned>0?'production-cost':''}><IconBuildingFactory2 size={13}/>+{rate(front.output)}/s</span></div>
            </section>)}</div>
            <section className="output-comparison" aria-label="Production comparison">
              <div className="output-heading"><span className="eyebrow">YOUR PRODUCTION</span><span>4 supporting cities</span></div>
              <div className="output-row"><span>Current</span><div className="output-bar"><i style={{width:current.output/4*100+'%'}}/></div><strong>+{rate(current.output)}/s</strong></div>
              <div className="output-row proposed"><span>Proposed</span><div className="output-bar"><i style={{width:proposed.output/4*100+'%'}}/></div><strong>+{rate(proposed.output)}/s</strong></div>
            </section>
            <div className="rule-definition"><span className="eyebrow">{input.proposed?'PROPOSED RULE':'BASELINE'}</span><p>{input.proposed?study.rule:'Mobilizing troops has no production penalty. All assigned troops can accumulate at the bridgeheads. No new regional bonuses are applied.'}</p></div>
          </aside>
        </div>
        <section className="challenge-note" aria-live="polite"><IconArrowRight size={18}/><div><span className="eyebrow">TRY TO BREAK THE IDEA</span><p>{study.limitation}</p></div></section>
      </section>
    </div>
    <footer className="review-footer"><span>MOCKUP / REVISION 02</span><p>Allocation and production only. No combat, AI, travel timing or win prediction. Proposed rules are not in the game.</p></footer>
  </main>;
}
