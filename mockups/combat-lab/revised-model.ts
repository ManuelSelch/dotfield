// Small independent rule experiments, never production simulation.
export interface Capture {
  time:number; attackers:number; defenders:number; garrison:number;
  progress:number; captured:boolean; committed:boolean; enemyReserve:number;
}
export const newCapture=():Capture=>({time:0,attackers:60,defenders:20,garrison:10,progress:0,captured:false,committed:false,enemyReserve:40});
export function tickCapture(state:Capture):Capture {
  if(state.captured||!state.committed||state.attackers===0)return state;
  if(state.defenders>0){
    // Simplified 1:1 battle phase retained deliberately to isolate occupation.
    const loss=Math.min(5,state.defenders,state.attackers);
    return {...state,time:state.time+1,attackers:state.attackers-loss,defenders:state.defenders-loss,garrison:Math.min(state.garrison,state.attackers-loss)};
  }
  const progress=Math.max(0,Math.min(100,state.progress+(state.garrison>=10?12.5:-12.5)));
  return {...state,time:state.time+1,progress,captured:progress===100};
}
export function reinforceCapture(state:Capture):Capture{
  if(!state.committed||state.captured||state.enemyReserve<10)return state;
  return {...state,defenders:state.defenders+10,enemyReserve:state.enemyReserve-10};
}
export function capturePhase(state:Capture){return state.captured?'Secured':!state.committed?'Ready':state.defenders>0?'Fighting':state.garrison>=10?'Occupying':'Unsecured';}

export type FlankDefense='hold'|'cover';
export interface Maneuver {time:number;you:number;enemy:number;morale:number;split:boolean;defense:FlankDefense;routed:boolean}
export const newManeuver=(split=false,defense:FlankDefense='hold'):Maneuver=>({time:0,you:48,enemy:80,morale:100,split,defense,routed:false});
export function tickManeuver(state:Maneuver):Maneuver{
  if(state.you===0||state.routed)return state;
  const time=state.time+1,flanked=state.split&&time>=4&&state.defense==='hold';
  const you=Math.max(0,state.you-5);
  return {...state,time,you,enemy:Math.max(0,state.enemy-(flanked?6:3)),morale:Math.max(0,state.morale-(flanked?25:2)),routed:state.morale<=(flanked?25:2)&&you>0};
}

export type Deployment='stack'|'spread';
export interface MovingControl {
  time:number;you:number[];enemy:number[];youOrder:Deployment;enemyOrder:Deployment;
  youTransit:number;enemyTransit:number;youScore:number;enemyScore:number;
}
export const newMovingControl=():MovingControl=>({time:0,you:[60,0,0],enemy:[90,0,0],youOrder:'stack',enemyOrder:'stack',youTransit:0,enemyTransit:0,youScore:0,enemyScore:0});
export function orderControl(state:MovingControl,side:'you'|'enemy',order:Deployment):MovingControl{
  const timeKey=side==='you'?'youTransit':'enemyTransit',orderKey=side==='you'?'youOrder':'enemyOrder';
  if(state[timeKey]>0||state[orderKey]===order||state.youScore>=12||state.enemyScore>=12)return state;
  // A stack's two detachments leave A for B/C, or return from B/C to A.
  const troops=side==='you'?60:90,third=troops/3;
  return {...state,[side]:[third,0,0],[timeKey]:4,[orderKey]:order};
}
export function controlPresence(state:MovingControl){
  return state.you.map((you,i)=>({you,enemy:state.enemy[i],owner:you>0&&state.enemy[i]>0?'contested' as const:you>0?'player' as const:state.enemy[i]>0?'enemy' as const:'neutral' as const}));
}
export function tickMovingControl(state:MovingControl):MovingControl{
  if(state.youScore>=12||state.enemyScore>=12)return state;
  let next={...state,time:state.time+1};
  // Score elapsed interval using its starting presence, not troops arriving at its end.
  const before=controlPresence(state);
  next.youScore=Math.min(12,state.youScore+(before.filter(s=>s.owner==='player').length>=2?1:0));
  next.enemyScore=Math.min(12,state.enemyScore+(before.filter(s=>s.owner==='enemy').length>=2?1:0));
  for(const side of ['you','enemy'] as const){
    const timeKey=side==='you'?'youTransit':'enemyTransit',orderKey=side==='you'?'youOrder':'enemyOrder';
    if(state[timeKey]===0)continue;
    next[timeKey]=state[timeKey]-1;
    if(next[timeKey]===0){const troops=side==='you'?60:90;next[side]=state[orderKey]==='spread'?[troops/3,troops/3,troops/3]:[troops,0,0];}
  }
  return next;
}

export type Role='guard'|'ranged'|'raider';
export type Army=Record<Role,number>;
export type Formation=Role|'balanced';
export const roles:Role[]=['guard','ranged','raider'];
export const roleArmy=(size:number,formation:Formation):Army=>formation==='balanced'?{guard:size/3,ranged:size/3,raider:size/3}:{guard:formation==='guard'?size:0,ranged:formation==='ranged'?size:0,raider:formation==='raider'?size:0};
export const total=(army:Army)=>roles.reduce((sum,role)=>sum+army[role],0);
const beats:Record<Role,Role>={guard:'raider',raider:'ranged',ranged:'guard'};
export function effectiveness(attacker:Army,defender:Army){
  const denominator=total(attacker)*total(defender);
  if(!denominator)return 0;
  let score=0;
  for(const a of roles)for(const d of roles)score+=attacker[a]*defender[d]*(a===d?1:beats[a]===d?2:.5);
  return score/denominator;
}
function lose(army:Army,casualties:number):Army{
  const count=total(army),loss=Math.min(count,casualties);
  if(!count)return army;
  const losses=roles.map(role=>({role,exact:loss*army[role]/count,amount:Math.floor(loss*army[role]/count)}));
  let remainder=loss-losses.reduce((sum,l)=>sum+l.amount,0);
  losses.sort((a,b)=>(b.exact-b.amount)-(a.exact-a.amount));
  for(const item of losses){if(remainder>0&&item.amount<army[item.role]){item.amount++;remainder--;}}
  return Object.fromEntries(losses.map(item=>[item.role,army[item.role]-item.amount])) as unknown as Army;
}
export interface RoleBattle {time:number;you:Army;enemy:Army;mode:'linear'|'roles'}
export const newRoleBattle=(you:Formation='ranged',enemy:Formation='guard',mode:RoleBattle['mode']='roles'):RoleBattle=>({time:0,you:roleArmy(60,you),enemy:roleArmy(90,enemy),mode});
export function tickRoleBattle(state:RoleBattle):RoleBattle{
  if(total(state.you)===0||total(state.enemy)===0)return state;
  if(state.mode==='linear'){const loss=Math.min(6,total(state.you),total(state.enemy));return {...state,time:state.time+1,you:lose(state.you,loss),enemy:lose(state.enemy,loss)};}
  const enemyLoss=Math.max(1,Math.floor(6*effectiveness(state.you,state.enemy)));
  const yourLoss=Math.max(1,Math.floor(6*effectiveness(state.enemy,state.you)));
  return {...state,time:state.time+1,you:lose(state.you,yourLoss),enemy:lose(state.enemy,enemyLoss)};
}
