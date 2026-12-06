import { useState } from 'react';
import { Badge } from '@mantine/core';
import { IconArrowUpRight, IconArrowBackUp, IconFlag, IconRoute, IconSwords } from '@tabler/icons-react';
import { RetreatExperiment, OccupationExperiment, FlankExperiment, ControlExperiment } from './experiments';

const ideas=[
  {id:'retreat',title:'Fight & retreat',tag:'Preserve strength',icon:IconArrowBackUp,component:RetreatExperiment,question:'Would retreat create a useful choice, or just more tapping?'},
  {id:'occupation',title:'Occupation',tag:'Secure, then advance',icon:IconFlag,component:OccupationExperiment,question:'Does leaving a capture force matter, or only slow the same conquest?'},
  {id:'flanking',title:'Flanking & morale',tag:'Win a position',icon:IconRoute,component:FlankExperiment,question:'Can position overcome numbers without turning flanking into an automatic win?'},
  {id:'control',title:'Distributed control',tag:'Win without conquest',icon:IconSwords,component:ControlExperiment,question:'Do multiple scoring sites force a choice against an opponent who responds?'}
];
export function App(){
  const [id,setId]=useState(()=>new URLSearchParams(location.search).get('idea')??'retreat');
  const idea=ideas.find(idea=>idea.id===id)??ideas[0];
  const Demo=idea.component;
  function select(id:string){setId(id);history.replaceState(null,'','?idea='+id);}
  return <main className="lab">
    <header className="app-header"><a href="./" className="brand"><span className="brand-mark"><i/><i/><i/></span>dotfield</a><div className="header-links"><a href="../tactical-challenges/">Earlier studies <IconArrowUpRight size={14}/></a><Badge color="gray" variant="outline" radius="sm">Combat lab / 01</Badge></div></header>
    <div className="workspace"><nav className="ideas" aria-label="Combat concepts"><div className="nav-heading"><span className="eyebrow">FOUR EXPERIMENTS</span><span>04</span></div><div className="idea-list">{ideas.map((item,index)=><button key={item.id} className={'idea '+(item.id===idea.id?'selected':'')} onClick={()=>select(item.id)} aria-pressed={item.id===idea.id}><item.icon size={20} stroke={1.4}/><span><strong>{item.title}</strong><small>{item.tag}</small></span><span className="number">0{index+1}</span></button>)}</div><div className="nav-note"><span className="eyebrow">NO ATTACK TAX.</span><p>Change what<br/>an army can do.</p></div></nav>
    <section className="study"><div className="study-header"><div><span className="eyebrow">INTERACTIVE RULE SKETCH</span><h1>{idea.title}</h1></div><span className="toy-badge">Not the game</span></div><Demo key={idea.id}/><div className="review-question"><span className="eyebrow">THE DESIGN QUESTION</span><p>{idea.question}</p></div></section></div>
    <footer className="footer"><span>MOCKUP / REVISION 01</span><p>Deterministic toy rules. No production code, attack penalties or staging caps.</p></footer>
  </main>;
}
