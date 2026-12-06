export type TroopRole='guard'|'ranged'|'raider';
export type ArrivalRule='city'|'arrival';
export interface RoleCity {
  id:string;name:string;role:TroopRole;units:number;
  rearm:{to:TroopRole;remaining:number}|null;
}
export interface RoleTransfer {id:number;source:string;target:string;role:TroopRole;units:number;remaining:number}
export interface CityRoleState {time:number;rule:ArrivalRule;cities:RoleCity[];transfers:RoleTransfer[];nextId:number;lastEvent:string}
export const roleNames:Record<TroopRole,string>={guard:'Guards',ranged:'Ranged',raider:'Raiders'};
export const REARM_SECONDS=6;
export const TRAVEL_SECONDS=4;
export const newCityRoles=(rule:ArrivalRule='city'):CityRoleState=>({
  time:0,rule,nextId:1,transfers:[],lastEvent:'Select a city and choose its troop role.',
  cities:[
    {id:'bridge',name:'Bridge city',role:'guard',units:48,rearm:null},
    {id:'west',name:'West supply',role:'ranged',units:36,rearm:null},
    {id:'east',name:'East supply',role:'raider',units:30,rearm:null},
  ]
});
export function rearmCity(state:CityRoleState,id:string,role:TroopRole):CityRoleState{
  const city=state.cities.find(c=>c.id===id);
  if(!city||city.rearm||city.role===role)return state;
  return {...state,cities:state.cities.map(c=>c.id===id?{...c,rearm:{to:role,remaining:REARM_SECONDS}}:c),lastEvent:city.name+' is re-equipping in place. No troops leave.'};
}
export function cancelRearm(state:CityRoleState,id:string):CityRoleState{
  if(!state.cities.find(c=>c.id===id)?.rearm)return state;
  return {...state,cities:state.cities.map(c=>c.id===id?{...c,rearm:null}:c),lastEvent:'Re-equipping cancelled. Troops keep their current role.'};
}
export function sendReinforcement(state:CityRoleState,source:string,target:string):CityRoleState{
  const from=state.cities.find(c=>c.id===source),to=state.cities.find(c=>c.id===target);
  if(!from||!to||source===target||from.rearm||from.units<13)return state;
  return {...state,nextId:state.nextId+1,
    cities:state.cities.map(c=>c.id===source?{...c,units:c.units-12}:c),
    transfers:[...state.transfers,{id:state.nextId,source,target,role:from.role,units:12,remaining:TRAVEL_SECONDS}],
    lastEvent:'12 '+roleNames[from.role]+' traveling to '+to.name+'.'
  };
}
export function tickCityRoles(state:CityRoleState):CityRoleState{
  let lastEvent=state.lastEvent;
  // Resolve the existing rearm job before endpoint arrivals. Production remains
  // current-role during the elapsed interval; the garrison changes as one unit.
  const cities=state.cities.map(city=>{
    const units=city.units<50?city.units+1:city.units;
    if(!city.rearm)return {...city,units};
    if(city.rearm.remaining>1)return {...city,units,rearm:{...city.rearm,remaining:city.rearm.remaining-1}};
    lastEvent=city.name+' now has '+units+' '+roleNames[city.rearm.to]+'.';
    return {...city,units,role:city.rearm.to,rearm:null};
  });
  const transfers:RoleTransfer[]=[];
  for(const transfer of state.transfers){
    if(transfer.remaining>1){transfers.push({...transfer,remaining:transfer.remaining-1});continue;}
    const city=cities.find(c=>c.id===transfer.target)!;
    city.units+=transfer.units;
    if(state.rule==='arrival'&&city.role!==transfer.role&&!city.rearm){
      city.rearm={to:transfer.role,remaining:REARM_SECONDS};
      lastEvent='12 '+roleNames[transfer.role]+' arrived. '+city.name+' will re-equip its whole garrison as '+roleNames[transfer.role]+'.';
    }else{
      lastEvent='12 '+roleNames[transfer.role]+' arrived and joined as '+roleNames[city.role]+'.';
    }
    // Incoming strength joins the current single-role garrison. Existing jobs
    // are never restarted or overridden by later reinforcements.
  }
  return {...state,time:state.time+1,cities,transfers,lastEvent};
}
export const armyCount=(state:CityRoleState)=>state.cities.reduce((sum,c)=>sum+c.units,0)+state.transfers.reduce((sum,t)=>sum+t.units,0);
export function matchup(role:TroopRole,enemy:TroopRole):'favorable'|'equal'|'unfavorable'{
  if(role===enemy)return 'equal';
  return ({guard:'raider',raider:'ranged',ranged:'guard'}[role]===enemy)?'favorable':'unfavorable';
}
