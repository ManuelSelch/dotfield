import { useState } from 'react';
import { Button, Progress, SegmentedControl, Slider } from '@mantine/core';
import { Arena, type Node, type Route } from './arena';
import { Experiment, Stats, Steps } from './experiments';
import {
  newCapture,tickCapture,capturePhase,reinforceCapture,newManeuver,tickManeuver,
  newMovingControl,orderControl,tickMovingControl,controlPresence,
  newRoleBattle,tickRoleBattle,total,effectiveness,type Formation,type RoleBattle
} from './revised-model';

function advance<T>(state:T,tick:(state:T)=>T,seconds:number){for(let i=0;i<seconds;i++)state=tick(state);return state;}
export function CaptureExperiment(){
  const [state,setState]=useState(newCapture);
  const fighting=state.committed&&state.defenders>0;
  const occupying=state.committed&&state.defenders===0;
  const mobile=occupying?state.attackers-state.garrison:0;
  const phase=capturePhase(state);
  const nodes:Node[]=[
    {id:'rear',x:180,y:65,owner:'enemy',units:state.enemyReserve,label:'Enemy reserves'},
    {id:'city',x:180,y:220,owner:state.captured?'player':occupying?'contested':'enemy',units:occupying?state.garrison:state.defenders,label:state.captured?'Captured':occupying?Math.round(state.progress)+'% secured':'Defenders',progress:occupying?state.progress:undefined},
    {id:'army',x:90,y:360,owner:'player',units:occupying?mobile:state.attackers,label:occupying?'Mobile survivors':fighting?'Attackers in combat':'Your attack force'},
    {id:'next',x:285,y:365,owner:'neutral',units:12,label:'Next target'}
  ];
  return <Experiment time={state.time} onReset={()=>setState(newCapture())} status={phase} board={<Arena nodes={nodes} routes={fighting?[{from:'army',to:'city',owner:'player'}]:[]} caption="Attack, defeat defenders, leave an occupation force, then secure ownership."/>}>
    <div className="phase-track" aria-label="Capture sequence">{['Attack','Fight','Secure'].map((label,i)=><span key={label} className={(i===0&&!state.committed||i===1&&fighting||i===2&&occupying?'active':'')}><b>{i+1}</b>{label}</span>)}</div>
    <h2>First win the fight.<br/>Then secure the city.</h2><p className="intro">Send 60 against 20. Surviving troops split into a capture force and an army free to move.</p>
    <Stats items={[[ 'Survivors',state.attackers],['Defenders',state.defenders],['Capture',Math.round(state.progress)+'%']]}/>
    {occupying&&<><div className="slider-heading"><label htmlFor="capture-force">Troops staying to capture</label><strong>{state.garrison} / {state.attackers}</strong></div><Slider id="capture-force" aria-label="Troops staying to capture" min={0} max={state.attackers} step={1} label={null} value={state.garrison} onChange={garrison=>setState(s=>({...s,garrison}))}/><p className="allocation-hint">{mobile} survivors free to move. At least 10 must stay for 8s.</p></>}
    <div className="decision-controls">{!state.committed?<Button radius="xl" onClick={()=>setState({...state,committed:true})}>Send attack</Button>:<Steps disabled={state.captured||state.attackers===0} onStep={seconds=>setState(s=>advance(s,tickCapture,seconds))}/>}<Button fullWidth radius="xl" variant="outline" color="orange" disabled={!state.committed||state.captured||state.enemyReserve<10||state.attackers===0} onClick={()=>setState(s=>reinforceCapture(s))}>Send 10 enemy reinforcements</Button></div>
    <div className="finding" aria-live="polite"><strong>{state.captured?'Ownership changed. The capture force can leave.':state.attackers===0?'The attack has no survivors.':!state.committed?'Start with Send attack.':fighting?'Capture cannot progress while defenders remain.':state.garrison<10?'Too few troops stayed. Progress decays.':'The ring advances while the occupation force holds.'}</strong><p>{occupying?'Try leaving 10, then all survivors: both take the same time. Reinforcements force another fight.':'The battle phase deliberately keeps 1:1 losses. Only the ownership rule changes here.'}</p></div>
    <p className="boundary">A capture delay is not a proven snowball fix. No movement to the next target or production is modeled.</p>
  </Experiment>;
}
export function ManeuverExperiment(){
  const [state,setState]=useState(()=>newManeuver(true));
  const arrived=state.split&&state.time>=4;
  const flanked=arrived&&state.defense==='hold'&&!state.routed;
  const front=state.split&&!arrived?state.you-24:state.split?Math.ceil(state.you/2):state.you;
  const flank=state.you-front;
  const covered=state.defense==='cover';
  const nodes:Node[]=[
    {id:'rear',x:180,y:55,owner:'enemy',units:state.routed?state.enemy:0,label:'Fallback, not casualties'},
    {id:'enemy',x:145,y:180,owner:state.routed?'neutral':'enemy',units:state.routed?0:covered?Math.ceil(state.enemy/2):state.enemy,label:state.routed?'Position abandoned':'Front defenders'},
    {id:'guard',x:285,y:150,owner:covered&&!state.routed?'enemy':'neutral',units:covered&&!state.routed?Math.floor(state.enemy/2):0,label:covered?'Flank covered':'Flank open'},
    {id:'front',x:85,y:325,owner:'player',units:Math.max(0,front),label:'Frontal force'},
    {id:'side',x:285,y:arrived?285:400,owner:state.split?'player':'neutral',units:flank,label:state.split?(arrived?'Second direction':'Arrives after 4s'):'No second force'}
  ];
  const routes:Route[]=state.routed?[{from:'enemy',to:'rear',owner:'enemy',retreat:true}]:state.you>0?[{from:'front',to:'enemy',owner:'player'},...(arrived?[{from:'side',to:covered?'guard':'enemy',owner:'player'} as Route]:[])]:[];
  return <Experiment time={state.time} onReset={()=>setState(newManeuver(state.split,state.defense))} status={state.routed?'Enemy withdrew':state.you===0?'Attack defeated':flanked?'Flank pressure active':covered?'Flank defended':'Approaching'} board={<Arena nodes={nodes} routes={routes} caption="Split attackers approach from two directions; a separate enemy force can cover the flank."/>}>
    <h2>Make them withdraw.<br/>Not disappear.</h2><p className="intro">Morale means willingness to hold this position. At zero, the surviving defenders retreat.</p>
    <div className="distribution"><label>Your approach</label><SegmentedControl fullWidth aria-label="Your approach" value={state.split?'split':'front'} onChange={value=>setState(newManeuver(value==='split',state.defense))} data={[{value:'front',label:'48 head-on'},{value:'split',label:'24 front + 24 flank'}]}/></div>
    <div className="distribution"><label>Enemy response</label><SegmentedControl fullWidth aria-label="Flank defense" value={state.defense} onChange={value=>setState(newManeuver(state.split,value==='cover'?'cover':'hold'))} data={[{value:'hold',label:'80 hold front'},{value:'cover',label:'40 front + 40 cover'}]}/></div>
    <p className="allocation-hint">Changing the setup resets the fight.</p>
    <Stats items={[[ 'Your survivors',state.you],['Enemy survivors',state.enemy],['Morale',state.morale+'%']]}/><Progress aria-label="Enemy morale" value={state.morale} color={state.morale<30?'orange':'red'} size="sm"/>
    <div className="pressure-indicator" data-active={flanked}><i/>{flanked?'Two directions: −25 morale/s':covered?'Separate cover stops flank pressure':'Head-on: −2 morale/s'}</div>
    <div className="decision-controls"><Steps disabled={state.routed||state.you===0} onStep={seconds=>setState(s=>advance(s,tickManeuver,seconds))}/></div>
    <div className="finding" aria-live="polite"><strong>{state.routed?state.enemy+' defenders escaped; the position is open.':covered?'The defender can prevent the morale shortcut.':'Try two directions, then let the enemy cover the flank.'}</strong><p>{state.routed?'Your '+state.you+' survivors won ground, not the whole war.':covered?'This toy still gives the larger covered force the advantage.':'The flank arrives at 4s. Advance twice by 4s, then compare the covered setup.'}</p></div>
    <p className="boundary">Placeholder losses: you 5/s, enemy 3/s or 6/s when flanked. No geometry, pursuit, friendly morale or equal-force balance test.</p>
  </Experiment>;
}
export function MovingControlExperiment(){
  const [state,setState]=useState(newMovingControl);
  const points=controlPresence(state);
  const finished=state.youScore>=12||state.enemyScore>=12;
  const nodes:Node[]=[
    {id:'enemy',x:180,y:55,owner:'enemy',label:'Enemy total: 90'},
    ...points.map((point,i):Node=>({id:['a','b','c'][i],x:[75,285,220][i],y:[230,195,365][i],owner:point.owner,flag:true,units:point.owner==='contested'?undefined:Math.max(point.you,point.enemy),label:['A','B','C'][i]+': '+point.you+' vs '+point.enemy})),
    {id:'home',x:70,y:435,owner:'player',label:'Your total: 60'}
  ];
  const routes:Route[]=[];
  if(state.youTransit>0)for(const to of ['b','c'])routes.push({from:state.youOrder==='spread'?'a':to,to:state.youOrder==='spread'?to:'a',owner:'player'});
  if(state.enemyTransit>0)for(const to of ['b','c'])routes.push({from:state.enemyOrder==='spread'?'a':to,to:state.enemyOrder==='spread'?to:'a',owner:'enemy'});
  const transit=(state.youTransit>0?40:0)+(state.enemyTransit>0?60:0);
  return <Experiment time={state.time} onReset={()=>setState(newMovingControl())} status={finished?'Control target reached':transit>0?'Forces redeploying':'Hold two of three'} board={<Arena nodes={nodes} routes={routes} caption="Three Relay-like objectives, with a four-second redeployment delay and a manually controlled enemy response."/>}>
    <h2>Multi-Relay.<br/>With a response window.</h2><p className="intro">Hold two of three sites to score 1/s. Changing deployment takes 4s; troops in transit do not contest a site.</p>
    <div className="scoreboard"><div><span>YOU</span><strong>{state.youScore}<small>/12</small></strong></div><div><span>ENEMY</span><strong>{state.enemyScore}<small>/12</small></strong></div></div>
    <div className="distribution"><label>Your 60 troops {state.youTransit>0?'— 40 moving, '+state.youTransit+'s left':''}</label><SegmentedControl fullWidth aria-label="Your control deployment" disabled={state.youTransit>0||finished} value={state.youOrder} onChange={value=>setState(s=>orderControl(s,'you',value==='spread'?'spread':'stack'))} data={[{value:'stack',label:'60 at A'},{value:'spread',label:'20 / 20 / 20'}]}/></div>
    <div className="distribution"><label>Enemy's 90 troops {state.enemyTransit>0?'— 60 moving, '+state.enemyTransit+'s left':''}</label><SegmentedControl fullWidth aria-label="Enemy control deployment" disabled={state.enemyTransit>0||finished} value={state.enemyOrder} onChange={value=>setState(s=>orderControl(s,'enemy',value==='spread'?'spread':'stack'))} data={[{value:'stack',label:'90 at A'},{value:'spread',label:'30 / 30 / 30'}]}/></div>
    <div className="decision-controls"><Steps disabled={finished} onStep={seconds=>setState(s=>advance(s,tickMovingControl,seconds))}/></div>
    <div className="finding" aria-live="polite"><strong>{finished?'The control target was reached.':points.every(p=>p.owner==='contested')?'The enemy has covered all three. Scoring stops.':state.youTransit>0||state.enemyTransit>0?'The army is moving, not teleporting.':'Try spreading first, then delay the enemy response.'}</strong><p>{finished?'Both armies still exist; this is a score win, not conquest.':'Compare an immediate response with waiting until you have scored 9 points. A timely response can still stop you.'}</p></div>
    <p className="boundary">Yes, this extends Relay. Any hostile presence still contests; combat and real travel geometry are omitted. No guarantee against a stronger reactive opponent.</p>
  </Experiment>;
}
const formationOptions=[{value:'guard',label:'Guards'},{value:'ranged',label:'Ranged'},{value:'raider',label:'Raiders'},{value:'balanced',label:'Mixed'}];
export function RolesExperiment(){
  const [setup,setSetup]=useState<{you:Formation;enemy:Formation;mode:RoleBattle['mode']}>({you:'ranged',enemy:'guard',mode:'roles'});
  const [state,setState]=useState(()=>newRoleBattle());
  const you=total(state.you),enemy=total(state.enemy);
  function configure(patch:Partial<typeof setup>){const next={...setup,...patch};setSetup(next);setState(newRoleBattle(next.you,next.enemy,next.mode));}
  const nodes:Node[]=[
    {id:'rear',x:180,y:65,owner:'enemy',units:0,label:'Enemy rear'},
    {id:'enemy',x:180,y:190,owner:enemy>0?'enemy':'neutral',units:enemy,label:setup.enemy==='balanced'?'Mixed force':setup.enemy},
    {id:'army',x:180,y:315,owner:you>0?'player':'neutral',units:you,label:setup.you==='balanced'?'Mixed force':setup.you},
    {id:'home',x:95,y:430,owner:'player',units:0,label:'Your rear'}
  ];
  return <Experiment time={state.time} onReset={()=>setState(newRoleBattle(setup.you,setup.enemy,setup.mode))} status={you===0&&enemy===0?'Both forces lost':you===0?'Your force lost':enemy===0?'Enemy force lost':'Composition test'} board={<Arena nodes={nodes} routes={you>0&&enemy>0?[{from:'army',to:'enemy',owner:'player'},{from:'enemy',to:'army',owner:'enemy'}]:[]} caption="Troop roles change combat efficiency; compare with linear one-for-one attrition."/>}>
    <h2>What troops?<br/>Not only how many.</h2><p className="intro">Your 60 face 90. Choose a composition, then let the enemy change theirs.</p>
    <SegmentedControl fullWidth aria-label="Role combat comparison" value={setup.mode} onChange={value=>configure({mode:value==='linear'?'linear':'roles'})} data={[{value:'linear',label:'1:1 attrition'},{value:'roles',label:'Troop roles'}]}/>
    <div className="counter-cycle"><span>Guards beat Raiders</span><span>Raiders beat Ranged</span><span>Ranged beat Guards</span></div>
    <div className="distribution"><label>Your composition</label><SegmentedControl fullWidth aria-label="Your troop roles" value={setup.you} onChange={value=>configure({you:value as Formation})} data={formationOptions}/></div>
    <div className="distribution"><label>Enemy composition</label><SegmentedControl fullWidth aria-label="Enemy troop roles" value={setup.enemy} onChange={value=>configure({enemy:value as Formation})} data={formationOptions}/></div>
    <p className="allocation-hint">Setup changes reset the fight.</p>
    <Stats items={[[ 'Your survivors',you],['Enemy survivors',enemy],['Your matchup',setup.mode==='linear'?'1×':you===0||enemy===0?'—':effectiveness(state.you,state.enemy).toFixed(2)+'×']]}/>
    <div className="decision-controls"><Steps disabled={you===0||enemy===0} onStep={seconds=>setState(s=>advance(s,tickRoleBattle,seconds))}/></div>
    <div className="finding" aria-live="polite"><strong>{you===0&&enemy===0?'Both forces were lost.':enemy===0?'A favorable composition overcame the troop deficit.':you===0?'Your composition did not overcome the deficit.':'Try Ranged vs Guards, then switch the enemy to Raiders.'}</strong><p>{setup.mode==='linear'?'In this comparison, both sides lose equal troops. The larger army wins.':'Base volley: 6 casualties. Counters deal 2×, equal roles 1×, countered roles 0.5×. Mixed forces average their matchups.'}</p></div>
    <p className="boundary">Abstract matchup combat, not real range or movement. Tests hard counters; may become a composition puzzle rather than positional strategy.</p>
  </Experiment>;
}
