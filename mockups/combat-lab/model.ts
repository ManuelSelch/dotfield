export interface Skirmish { time:number; you:number; enemy:number; escaped:number; retreat:number|null; delayed:number }
export const newSkirmish=():Skirmish=>({time:0,you:48,enemy:80,escaped:0,retreat:null,delayed:0});
export function tickSkirmish(state:Skirmish):Skirmish {
  if(state.you===0) return state;
  const retreat=state.retreat===null?null:state.retreat-1;
  const you=Math.max(0,state.you-4);
  const leaving=retreat===0;
  return {...state,time:state.time+1,delayed:state.delayed+1,you:leaving?0:you,enemy:Math.max(0,state.enemy-(state.retreat===null?3:0)),escaped:leaving?you:state.escaped,retreat};
}
export interface Occupation {time:number; garrison:number; progress:number; controlled:boolean; contested:boolean}
export const newOccupation=():Occupation=>({time:0,garrison:20,progress:0,controlled:false,contested:false});
export function tickOccupation(state:Occupation):Occupation {
  if(state.controlled) return state;
  if(state.contested) return {...state,time:state.time+1,controlled:false};
  const progress=Math.max(0,Math.min(100,state.progress+(state.garrison>=10?12.5:-12.5)));
  return {...state,time:state.time+1,progress,controlled:progress===100};
}
export interface Flank {time:number; you:number; enemy:number; morale:number; routed:boolean; split:boolean}
export const newFlank=(split=false):Flank=>({time:0,you:48,enemy:80,morale:100,routed:false,split});
export function tickFlank(state:Flank):Flank {
  if(state.you===0||state.routed) return state;
  const time=state.time+1,flanked=state.split&&time>=4;
  const you=Math.max(0,state.you-5);
  const enemy=Math.max(0,state.enemy-(flanked?6:3));
  const morale=Math.max(0,state.morale-(flanked?25:2));
  return {...state,time,you,enemy,morale,routed:morale===0&&you>0};
}
export type Distribution='concentrated'|'spread';
export interface Control {time:number;youScore:number;enemyScore:number;you:Distribution;enemy:Distribution}
export const newControl=():Control=>({time:0,youScore:0,enemyScore:0,you:'concentrated',enemy:'concentrated'});
export function sites(state:Control) {
  const you=state.you==='spread'?[20,20,20]:[60,0,0];
  const enemy=state.enemy==='spread'?[30,30,30]:[90,0,0];
  return you.map((troops,i)=>({you:troops,enemy:enemy[i],owner:troops>0&&enemy[i]>0?'contested' as const:troops>0?'player' as const:enemy[i]>0?'enemy' as const:'neutral' as const}));
}
export function tickControl(state:Control):Control {
  if(state.youScore>=12||state.enemyScore>=12) return state;
  const points=sites(state);
  return {...state,time:state.time+1,youScore:Math.min(12,state.youScore+(points.filter(s=>s.owner==='player').length>=2?1:0)),enemyScore:Math.min(12,state.enemyScore+(points.filter(s=>s.owner==='enemy').length>=2?1:0))};
}
