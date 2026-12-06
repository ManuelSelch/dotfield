import { useState, type ReactNode } from 'react';
import { ActionIcon, Button, Progress, SegmentedControl, Slider } from '@mantine/core';
import { IconArrowBackUp, IconArrowRight, IconRefresh, IconPlayerSkipForward } from '@tabler/icons-react';
import { Arena, type Node, type Route } from './arena';
import { newSkirmish, tickSkirmish, newOccupation, tickOccupation, newFlank, tickFlank, newControl, tickControl, sites, type Distribution } from './model';

function advance<T>(state:T,tick:(state:T)=>T,seconds:number) {let next=state;for(let i=0;i<seconds;i++)next=tick(next);return next;}
export function Stats({items}:{items:[string,string|number][]}) {
  return <div className="stats">{items.map(([label,value])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>;
}
export function Steps({onStep,disabled=false}:{onStep:(seconds:number)=>void;disabled?:boolean}) {
  return <div className="step-buttons"><Button fullWidth radius="xl" disabled={disabled} onClick={()=>onStep(1)} rightSection={<IconArrowRight size={16}/>}>Advance 1s</Button><Button aria-label="Advance four seconds" variant="light" radius="xl" disabled={disabled} onClick={()=>onStep(4)}><IconPlayerSkipForward size={17}/><span>4s</span></Button></div>;
}
export function Experiment({board,children,time,onReset,status}:{board:ReactNode;children:ReactNode;time:number;onReset:()=>void;status:string}) {
  return <div className="experiment"><section className="map-column"><div className="map-header"><span><i/>{status}</span><div><span className="clock">{String(time).padStart(2,'0')}s</span><ActionIcon aria-label="Reset experiment" variant="subtle" color="gray" onClick={onReset}><IconRefresh size={17}/></ActionIcon></div></div>{board}<div className="legend"><span><i className="you"/>You</span><span><i className="enemy"/>Enemy</span><span><i className="contested"/>Contested</span></div></section><section className="interaction-panel">{children}</section></div>;
}
export function RetreatExperiment() {
  const [state,setState]=useState(newSkirmish);
  const leaving=state.retreat!==null;
  const nodes:Node[]=[{id:'rear',x:180,y:65,owner:'enemy',units:0,label:'Enemy rear'},{id:'enemy',x:180,y:175,owner:'enemy',units:state.enemy,label:'Attacking force'},{id:'fight',x:180,y:275,owner:state.you>0?'player':'neutral',units:state.you,label:state.you>0?(leaving?'Disengaging':'Holding the approach'):'Approach open'},{id:'home',x:100,y:405,owner:'player',units:32+state.escaped,label:'Home + survivors'},{id:'other',x:290,y:385,owner:'neutral',units:10}];
  const routes:Route[]=state.you>0?[{from:'enemy',to:'fight',owner:'enemy'},...(leaving?[{from:'fight',to:'home',owner:'player',retreat:true} as Route]:[])]:[];
  return <Experiment time={state.time} onReset={()=>setState(newSkirmish())} status={state.you===0?(state.escaped>0?'Force withdrawn':'Force lost'):leaving?'Withdrawing':'Engaged'} board={<Arena nodes={nodes} routes={routes} caption="A smaller force holds an approach and can retreat home."/>}>
    <span className="eyebrow">01 / SURVIVAL HAS VALUE</span><h2>Lose the position.<br/>Keep the army.</h2><p className="intro">48 defenders face 80 attackers. Fight for time, then decide when to leave.</p>
    <Stats items={[[String(state.you>0?'In contact':'Escaped'),state.you>0?state.you:state.escaped],['Your losses',48-state.you-state.escaped],['Delay',state.delayed+'s']]}/>
    <div className="rule-box"><span className="eyebrow">TOY RULE</span><p>Each second costs you 4 troops and them 3. Retreat takes 2 seconds; you stop firing but remain exposed until you escape.</p></div>
    <div className="decision-controls"><Button fullWidth variant="outline" radius="xl" leftSection={<IconArrowBackUp size={17}/>} disabled={leaving||state.you===0} onClick={()=>setState({...state,retreat:2})}>Retreat home</Button><Steps disabled={state.you===0} onStep={seconds=>setState(s=>advance(s,tickSkirmish,seconds))}/></div>
    <div className="finding" aria-live="polite">{state.escaped>0?<><strong>{state.escaped} survived the withdrawal.</strong><p>The enemy gains the approach. Your survivors are available elsewhere.</p></>:state.you===0?<><strong>No force left to redeploy.</strong><p>Compare with withdrawing earlier.</p></>:<><strong>Try holding for 4s, then retreat.</strong><p>Reset and compare with fighting to the end.</p></>}</div>
    <p className="boundary">Tests preservation and timing, not a way to beat 80 with 48. Pursuit and the rest of the battle are omitted.</p>
  </Experiment>;
}
export function OccupationExperiment() {
  const [state,setState]=useState(newOccupation);
  const mobile=60-state.garrison;
  const nodes:Node[]=[{id:'enemy',x:180,y:65,owner:'enemy',units:40,label:'Returning force'},{id:'city',x:180,y:230,owner:state.contested?'contested':state.controlled?'player':'enemy',units:state.garrison,label:state.contested?'Capture contested':state.controlled?'City secured':Math.round(state.progress)+'% occupied',progress:state.progress},{id:'mobile',x:95,y:390,owner:'player',units:mobile,label:'Free to move'},{id:'next',x:290,y:330,owner:'neutral',units:12,label:'Next target'}];
  return <Experiment time={state.time} onReset={()=>setState(newOccupation())} status={state.contested?'Contested':state.controlled?'Secured':'Occupation'} board={<Arena nodes={nodes} routes={state.contested?[{from:'enemy',to:'city',owner:'enemy'}]:[]} caption="Occupation separates taking a position from securing its ownership."/>}>
    <span className="eyebrow">02 / COMMITMENT, NOT A TOLL</span><h2>Winning the fight<br/>is not the capture.</h2><p className="intro">The defenders are already beaten. How many of your 60 troops stay while the city changes hands?</p>
    <Stats items={[[ 'Occupation',Math.round(state.progress)+'%'],['Mobile',mobile],['Needed to hold',10]]}/>
    <div className="slider-heading"><label htmlFor="occupation-garrison">Leave behind</label><strong>{state.garrison} troops</strong></div><Slider id="occupation-garrison" aria-label="Occupation garrison" value={state.garrison} onChange={garrison=>setState({...state,garrison})} min={0} max={60} step={5} label={null}/>
    <div className="rule-box"><span className="eyebrow">TOY RULE</span><p>At least 10 troops secure the city in 8 seconds. More troops do not speed it up. Below 10, unfinished progress decays. Hostile presence pauses capture.</p></div>
    <div className="decision-controls"><Button variant="outline" color={state.contested?'teal':'orange'} fullWidth radius="xl" onClick={()=>setState({...state,contested:!state.contested,controlled:false})}>{state.contested?'Remove counterforce':'Counterforce arrives'}</Button><Steps disabled={state.controlled&&!state.contested} onStep={seconds=>setState(s=>advance(s,tickOccupation,seconds))}/></div>
    <div className="finding" aria-live="polite"><strong>{state.contested?'More troops do not bypass the contest.':state.controlled?'Now you can move on.':state.garrison<10?'Your advance has left the capture unsecured.':'The remaining '+mobile+' troops can act elsewhere.'}</strong><p>{state.contested?'A fight would have to resolve first; combat is not simulated in this experiment.':'Try leaving 10, then 60. Compare capture speed and mobile strength.'}</p></div>
    <p className="boundary">No troops are charged or destroyed to capture. Occupation delays can still become busywork for a large army.</p>
  </Experiment>;
}
export function FlankExperiment() {
  const [state,setState]=useState(()=>newFlank());
  const arrived=state.split&&state.time>=4;
  const front=state.split&&!arrived?Math.max(0,state.you-24):state.split?Math.ceil(state.you/2):state.you;
  const flank=state.you-front;
  const nodes:Node[]=[{id:'rear',x:180,y:55,owner:'enemy',units:state.routed?state.enemy:0,label:'Enemy fallback'},{id:'enemy',x:180,y:170,owner:state.routed?'neutral':'enemy',units:state.routed?0:state.enemy,label:state.routed?'Position abandoned':'Morale '+state.morale+'%'},{id:'front',x:90,y:300,owner:'player',units:front,label:'Frontal force'},{id:'side',x:285,y:arrived?230:335,owner:state.split?'player':'neutral',units:flank,label:state.split?(arrived?'Flank engaged':'Flank arrives at 4s'):'Unused route'},{id:'home',x:150,y:425,owner:'player',units:0}];
  const routes:Route[]=state.routed?[{from:'enemy',to:'rear',owner:'enemy',retreat:true}]:state.you>0?[{from:'front',to:'enemy',owner:'player'},...(arrived?[{from:'side',to:'enemy',owner:'player'} as Route]:[])]:[];
  return <Experiment time={state.time} onReset={()=>setState(newFlank(state.split))} status={state.routed?'Enemy routed':state.you===0?'Attack defeated':arrived?'Two directions':'Approaching'} board={<Arena nodes={nodes} routes={routes} caption="Two attacking directions reduce enemy morale; routed survivors fall back rather than die."/>}>
    <span className="eyebrow">03 / POSITION CHANGES COMBAT</span><h2>Dislodge an army.<br/>Do not erase it.</h2><p className="intro">48 attackers face 80. Compare a frontal push with a delayed second approach.</p>
    <SegmentedControl fullWidth aria-label="Attack direction" value={state.split?'split':'front'} onChange={value=>setState(newFlank(value==='split'))} data={[{value:'front',label:'Frontal push'},{value:'split',label:'Two directions'}]}/>
    <Stats items={[[ 'Your survivors',state.you],['Enemy survivors',state.enemy],['Enemy morale',state.morale+'%']]}/>
    <Progress value={state.morale} color={state.morale<30?'orange':'red'} size="sm" aria-label="Enemy morale"/>
    <div className="rule-box"><span className="eyebrow">TOY RULE</span><p>You lose 5/s. The enemy loses 3/s head-on, 6/s when flanked. After 4s, two directions drain 25 morale/s instead of 2. At zero morale, survivors retreat.</p></div>
    <div className="decision-controls"><Steps disabled={state.routed||state.you===0} onStep={seconds=>setState(s=>advance(s,tickFlank,seconds))}/></div>
    <div className="finding" aria-live="polite"><strong>{state.routed?'They lost the position, not their whole army.':state.you===0?'The frontal push ran out of troops.':'Try both approaches for 8 seconds.'}</strong><p>{state.routed?state.enemy+' enemy troops survive to fight again. Your '+state.you+' survivors cannot assume the war is won.':'Numbers and casualties still matter. The second direction changes the local result in this deliberately favorable setup.'}</p></div>
    <p className="boundary">The opponent does not cover the flank. Morale values are arbitrary; a real version needs symmetrical rules and counterplay.</p>
  </Experiment>;
}
export function ControlExperiment() {
  const [state,setState]=useState(newControl);
  const points=sites(state);
  const nodes:Node[]=[{id:'enemy',x:180,y:55,owner:'enemy',label:'Enemy army: 90'},{id:'a',x:75,y:230,owner:points[0].owner,flag:true,label:points[0].you+' vs '+points[0].enemy,units:points[0].owner==='contested'?undefined:Math.max(points[0].you,points[0].enemy)},{id:'b',x:285,y:195,owner:points[1].owner,flag:true,label:points[1].you+' vs '+points[1].enemy,units:points[1].owner==='contested'?undefined:Math.max(points[1].you,points[1].enemy)},{id:'c',x:220,y:365,owner:points[2].owner,flag:true,label:points[2].you+' vs '+points[2].enemy,units:points[2].owner==='contested'?undefined:Math.max(points[2].you,points[2].enemy)},{id:'home',x:70,y:435,owner:'player',label:'Your army: 60'}];
  const complete=state.youScore>=12||state.enemyScore>=12;
  function distribution(who:'you'|'enemy',value:string){setState({...state,[who]:value as Distribution});}
  return <Experiment time={state.time} onReset={()=>setState(newControl())} status={complete?'Control target reached':'Hold two of three'} board={<Arena nodes={nodes} caption="Three separated objectives score only when held without hostile presence."/>}>
    <span className="eyebrow">04 / A DIFFERENT WAY TO WIN</span><h2>Win control.<br/>Not the body count.</h2><p className="intro">You have 60 troops; they have 90. Hold any two sites uncontested to score. First to 12 wins this toy round.</p>
    <div className="scoreboard"><div><span>YOU</span><strong>{state.youScore}<small>/12</small></strong></div><div><span>ENEMY</span><strong>{state.enemyScore}<small>/12</small></strong></div></div>
    <div className="distribution"><label>Your deployment</label><SegmentedControl fullWidth aria-label="Your deployment" value={state.you} onChange={value=>distribution('you',value)} data={[{value:'concentrated',label:'Concentrate 60'},{value:'spread',label:'Spread 20 / 20 / 20'}]}/></div>
    <div className="distribution"><label>Enemy response</label><SegmentedControl fullWidth aria-label="Enemy deployment" value={state.enemy} onChange={value=>distribution('enemy',value)} data={[{value:'concentrated',label:'Concentrate 90'},{value:'spread',label:'Spread 30 / 30 / 30'}]}/></div>
    <div className="rule-box"><span className="eyebrow">TOY RULE</span><p>Holding two sites earns 1 point/s. Any hostile presence contests a site, regardless of numbers. Changing deployment moves troops instantly in this study.</p></div>
    <div className="decision-controls"><Steps disabled={complete} onStep={seconds=>setState(s=>advance(s,tickControl,seconds))}/></div>
    <div className="finding" aria-live="polite"><strong>{complete?'A control win, with both armies still alive.':points.filter(p=>p.owner==='player').length>=2?'You can score while avoiding their main army.':points.every(p=>p.owner==='contested')?'The larger army has covered every site.':'Try spreading while they stay concentrated.'}</strong><p>{points.every(p=>p.owner==='contested')?'Scoring stops. Combat would decide what happens next; that is deliberately not simulated.':'Then spread the enemy too. Does this expose a real choice, or another problem the leader can easily solve?'}</p></div>
    <p className="boundary">This tests the victory condition only. No combat or travel means it cannot demonstrate a comeback against a reacting opponent.</p>
  </Experiment>;
}
