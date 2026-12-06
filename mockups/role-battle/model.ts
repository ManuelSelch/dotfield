export type Role='guard'|'ranged'|'raider';
export type Side='player'|'enemy';
export type Owner=Side|'neutral';
export interface City {id:string;name:string;x:number;y:number;owner:Owner;role:Role;units:number;rearm:{role:Role;left:number}|null}
export interface Army {id:number;source:string;target:string;owner:Side;role:Role;units:number;remaining:number;duration:number}
export interface Battle {time:number;cities:City[];armies:Army[];nextId:number;opponent:'reactive'|'hold';outcome:'playing'|'victory'|'defeat';events:string[];stats:{enemyOrders:number;enemyRearms:number}}
export const names:Record<Role,string>={guard:'Guards',ranged:'Ranged',raider:'Raiders'};
export const counters:Record<Role,Role>={guard:'raider',raider:'ranged',ranged:'guard'};
export const counterTo:Record<Role,Role>={guard:'ranged',ranged:'raider',raider:'guard'};
export const links:[string,string][]=[['west','east'],['west','west-pass'],['east','east-pass'],['west-pass','east-pass'],['west-pass','fort'],['east-pass','fort'],['fort','north-west'],['fort','north-east'],['north-west','north-east']];
const c=(id:string,name:string,x:number,y:number,owner:Owner,role:Role,units:number):City=>({id,name,x,y,owner,role,units,rearm:null});
export function newBattle(opponent:Battle['opponent']='reactive'):Battle {
  return {time:0,nextId:1,opponent,outcome:'playing',armies:[],events:['Select your city, then a linked target to send troops.'],stats:{enemyOrders:0,enemyRearms:0},cities:[
    c('west','West supply',75,420,'player','ranged',40),c('east','East supply',285,420,'player','raider',40),
    c('west-pass','West approach',80,280,'neutral','guard',8),c('east-pass','East approach',280,280,'neutral','raider',8),
    c('fort','Bastion',180,165,'enemy','guard',36),c('north-west','Northwest supply',70,60,'enemy','guard',30),c('north-east','Northeast supply',290,60,'enemy','ranged',30)
  ]};
}
function log(state:Battle,message:string):Battle{return {...state,events:[message,...state.events].slice(0,7)};}
export const multiplier=(a:Role,b:Role)=>a===b?1:counters[a]===b?2:.5;
export function legalTargets(state:Battle,source:string){return links.flatMap(([a,b])=>a===source?[b]:b===source?[a]:[]);}
export function chooseRole(state:Battle,id:string,role:Role,side:Side):Battle{
  const city=state.cities.find(c=>c.id===id);
  if(state.outcome!=='playing'||!city||city.owner!==side||city.rearm||city.role===role)return state;
  return log({...state,cities:state.cities.map(c=>c.id===id?{...c,rearm:{role,left:6}}:c)},city.name+': re-equipping as '+names[role]+' (6s).');
}
export function sendArmy(state:Battle,source:string,target:string,units:number,side:Side):Battle{
  const from=state.cities.find(c=>c.id===source),to=state.cities.find(c=>c.id===target);
  if(state.outcome!=='playing'||!from||!to||from.owner!==side||from.rearm||!Number.isInteger(units)||units<1||units>=from.units||!legalTargets(state,source).includes(target))return state;
  const duration=Math.max(3,Math.ceil(Math.hypot(from.x-to.x,from.y-to.y)/35));
  return log({...state,nextId:state.nextId+1,cities:state.cities.map(c=>c.id===source?{...c,units:c.units-units}:c),armies:[...state.armies,{id:state.nextId,source,target,owner:side,role:from.role,units,remaining:duration,duration}]},units+' '+names[from.role]+': '+from.name+' → '+to.name+'.');
}
export function resolveArrival(state:Battle,army:Army):Battle{
  const target=state.cities.find(c=>c.id===army.target)!;
  let next:City;
  let message:string;
  if(target.owner===army.owner){
    next={...target,units:target.units+army.units,rearm:target.rearm??(target.role!==army.role?{role:army.role,left:6}:null)};
    message=army.units+' '+names[army.role]+' reinforced '+target.name+(next.rearm?' / next role: '+names[next.rearm.role]:'.');
  }else{
    const factor=multiplier(army.role,target.role);
    if(army.units*factor>target.units){
      const survivors=army.units-Math.ceil(target.units/factor);
      next={...target,owner:army.owner,role:army.role,units:survivors,rearm:null};
      message=target.name+' captured by '+army.owner+' / '+survivors+' '+names[army.role]+' survive.';
    }else{
      next={...target,units:target.units-Math.floor(army.units*factor)};
      message=target.name+' held / '+army.units+' attackers lost, '+(target.units-next.units)+' defenders lost.';
    }
  }
  return log({...state,cities:state.cities.map(c=>c.id===target.id?next:c)},message);
}
export const armyTotal=(state:Battle,side:Side)=>state.cities.filter(c=>c.owner===side).reduce((sum,c)=>sum+c.units,0)+state.armies.filter(a=>a.owner===side).reduce((sum,a)=>sum+a.units,0);
function decideEnemy(state:Battle):Battle{
  // Deterministic local heuristic; only visible state, no scripted success.
  const own=state.cities.filter(c=>c.owner==='enemy');
  for(const city of own){
    if(city.rearm)continue;
    const hostile=state.armies.filter(a=>a.target===city.id&&a.owner==='player').sort((a,b)=>a.remaining-b.remaining)[0];
    const adjacent=state.cities.filter(c=>c.owner==='player'&&legalTargets(state,city.id).includes(c.id)).sort((a,b)=>b.units-a.units)[0];
    const desired=hostile?counterTo[hostile.role]:adjacent?counterTo[adjacent.role]:null;
    // Review composition less often than orders, avoiding constant counter-swap
    // loops that lock every frontline source instead of actually attacking.
    if(desired&&desired!==city.role&&state.time%12===0){
      const result=chooseRole(state,city.id,desired,'enemy');
      return {...result,stats:{...result.stats,enemyRearms:result.stats.enemyRearms+1}};
    }
  }
  const candidates:{source:string;target:string;units:number;score:number}[]=[];
  for(const city of own){
    if(city.rearm||city.units<18||state.armies.some(a=>a.source===city.id&&a.owner==='enemy'))continue;
    const units=Math.floor((city.units-1)*.8);
    for(const id of legalTargets(state,city.id)){
      const target=state.cities.find(c=>c.id===id)!;
      if(target.owner==='enemy'){
        const frontline=legalTargets(state,target.id).some(id=>state.cities.find(c=>c.id===id)!.owner!=='enemy');
        const sourceFront=legalTargets(state,city.id).some(id=>state.cities.find(c=>c.id===id)!.owner!=='enemy');
        if(frontline&&!sourceFront&&target.units<65&&!target.rearm&&target.role===city.role)candidates.push({source:city.id,target:id,units,score:8});
        continue;
      }
      if(units*multiplier(city.role,target.role)>target.units+3)candidates.push({source:city.id,target:id,units,score:(target.owner==='player'?35:20)-target.units/10});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  if(!candidates.length)return state;
  const action=candidates[0],result=sendArmy(state,action.source,action.target,action.units,'enemy');
  return {...result,stats:{...result.stats,enemyOrders:result.stats.enemyOrders+1}};
}
export function tickBattle(state:Battle):Battle{
  if(state.outcome!=='playing')return state;
  let next:Battle={...state,time:state.time+1,cities:state.cities.map(c=>({...c,units:c.owner!=='neutral'&&c.units<50?c.units+1:c.units,rearm:c.rearm?c.rearm.left<=1?null:{...c.rearm,left:c.rearm.left-1}:null,role:c.rearm?.left===1?c.rearm.role:c.role})),armies:state.armies.filter(a=>a.remaining>1).map(a=>({...a,remaining:a.remaining-1}))};
  // Stable departure IDs determine simultaneous arrivals. No future commands are assumed.
  for(const army of state.armies.filter(a=>a.remaining<=1).sort((a,b)=>a.id-b.id))next=resolveArrival(next,army);
  const alive=(side:Side)=>next.cities.some(c=>c.owner===side)||next.armies.some(a=>a.owner===side&&a.units>0);
  if(!alive('player'))return {...next,outcome:'defeat'};
  if(!alive('enemy'))return {...next,outcome:'victory'};
  if(next.opponent==='reactive'&&next.time%3===0)next=decideEnemy(next);
  return next;
}
