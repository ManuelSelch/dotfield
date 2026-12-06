import { IconShield, IconBow, IconBolt } from '@tabler/icons-react';
import { links,names,type Battle,type City,type Role } from './model';
export const roleIcons={guard:IconShield,ranged:IconBow,raider:IconBolt};
const colors={player:'#267c72',enemy:'#bd624e',neutral:'#a5b298'};
function polygon(city:City,cities:City[]){
  let points=[[0,0],[360,0],[360,480],[0,480]];
  for(const other of cities){
    if(city.id===other.id)continue;
    const nx=other.x-city.x,ny=other.y-city.y,limit=(other.x**2+other.y**2-city.x**2-city.y**2)/2,result:number[][]=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],da=a[0]*nx+a[1]*ny-limit,db=b[0]*nx+b[1]*ny-limit;
      if(da<=0)result.push(a);
      if((da<=0)!==(db<=0)){const t=da/(da-db);result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
    }points=result;
  }return points.map(p=>p.join(',')).join(' ');
}
function Troop({role,x,y,color}:{role:Role;x:number;y:number;color:string}){
  if(role==='guard')return <rect x={x-2} y={y-2} width="4" height="4" rx=".5" fill={color}/>;
  if(role==='ranged')return <path d={'M'+x+' '+(y-3)+' l3 5 h-6Z'} fill={color}/>;
  return <path d={'M'+x+' '+(y-3)+' l3 3 l-3 3 l-3 -3Z'} fill={color}/>;
}
export function Field({state,selected,targets,onCity}:{state:Battle;selected:string|null;targets:string[];onCity:(id:string)=>void}){
  return <div className="field" aria-label="Role battlefield">
    <svg viewBox="0 0 360 480" aria-hidden="true">
      <defs><pattern id="field-paper" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".55" fill="#9fa994" opacity=".19"/></pattern></defs>
      <rect width="360" height="480" fill="#eef1e7"/>
      {state.cities.map(c=><polygon key={c.id} points={polygon(c,state.cities)} fill={colors[c.owner]} fillOpacity={c.owner==='neutral'?.03:.10} stroke="#b8c2ad" strokeWidth=".8"/>)}
      <rect width="360" height="480" fill="url(#field-paper)"/>
      {links.map(([a,b])=>{const from=state.cities.find(c=>c.id===a)!,to=state.cities.find(c=>c.id===b)!;return <line key={a+b} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={selected===a||selected===b?'#9db39b':'#bec9b3'} strokeWidth="1.2" strokeDasharray="3 5"/>;})}
      <path d="M143 270 L154 220 L170 250 L192 218 L214 270Z" fill="#c8cdbb" stroke="#b3bba4"/>
      <path d="M154 220 L163 247 L170 250 M192 218 L192 259 L214 270" stroke="#b3bba4" fill="none"/>
      {state.armies.map(army=>{
        const a=state.cities.find(c=>c.id===army.source)!,b=state.cities.find(c=>c.id===army.target)!,progress=1-army.remaining/army.duration,x=a.x+(b.x-a.x)*progress,y=a.y+(b.y-a.y)*progress;
        return <g key={army.id} transform={'translate('+x+' '+y+')'}>
          <rect x="-28" y="-13" width="56" height="26" rx="8" fill="#fafbf4" stroke={colors[army.owner]}/>
          <Troop role={army.role} x={-15} y={0} color={colors[army.owner]}/>
          <text x="5" y="4" textAnchor="middle" fill={colors[army.owner]} fontSize="11" fontWeight="600">{army.units}</text>
        </g>;
      })}
    </svg>
    {state.cities.map(city=>{const Icon=roleIcons[city.role];return <button key={city.id} className={'city '+city.owner+(selected===city.id?' selected':'')+(targets.includes(city.id)?' target':'')} style={{left:city.x/360*100+'%',top:city.y/480*100+'%'}} onClick={()=>onCity(city.id)} aria-label={city.name+', '+city.owner+', '+city.units+' '+names[city.role]+(city.rearm?', re-equipping as '+names[city.rearm.role]+' in '+city.rearm.left+' seconds':'')} aria-pressed={selected===city.id}>
      <span className="city-role"><Icon size={18} stroke={1.6}/>{city.rearm&&<span>{city.rearm.left}s</span>}</span><span className="city-count">{city.units}</span><span className="city-name">{city.name}</span>
    </button>;})}
  </div>;
}
