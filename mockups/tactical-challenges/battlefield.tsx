import { IconBuildingFactory2, IconPlane, IconShield, IconBroadcast } from '@tabler/icons-react';
import type { City, Owner, Scenario } from './scenarios';

export const colors: Record<Owner, string> = {player:'#267c72',enemy:'#bd624e',neutral:'#a5afa0',rival:'#7967a1'};
const roles = {factory:IconBuildingFactory2,airfield:IconPlane,defender:IconShield,relay:IconBroadcast};
export function region(city: City, cities: City[]) {
  let polygon = [[0,0],[360,0],[360,480],[0,480]];
  for (const other of cities) {
    if (other.id === city.id) continue;
    const nx = other.x-city.x, ny = other.y-city.y;
    const limit = (other.x**2+other.y**2-city.x**2-city.y**2)/2;
    const clipped: number[][] = [];
    for (let i=0;i<polygon.length;i++) {
      const a=polygon[i], b=polygon[(i+1)%polygon.length];
      const da=a[0]*nx+a[1]*ny-limit, db=b[0]*nx+b[1]*ny-limit;
      if (da<=0) clipped.push(a);
      if ((da<=0)!==(db<=0)) { const t=da/(da-db); clipped.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]); }
    }
    polygon=clipped;
  }
  return polygon.map(p=>p.join(',')).join(' ');
}
export function Battlefield({scenario,plan,stage}: {scenario:Scenario;plan:number;stage:number}) {
  const branch=scenario.plans[plan];
  const cities=scenario.cities.map(city=>stage===2?{...city,...branch.changes[city.id]}:city);
  return (
    <svg className="battlefield" viewBox="0 0 360 480" role="img" aria-label={scenario.title+' battlefield, '+['opening','planned moves','illustrative consequence'][stage]}>
      <defs>
        <pattern id="paper" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".55" fill="#9fa994" opacity=".19"/></pattern>
        {Object.entries(colors).map(([owner,color])=><marker key={owner} id={'arrow-'+owner} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill={color}/></marker>)}
      </defs>
      <rect width="360" height="480" fill="#eef1e7"/>
      {cities.map(city=><polygon key={city.id} points={region(city,cities)} fill={city.owner==='neutral'?'#f4f5ee':colors[city.owner]} fillOpacity={city.owner==='neutral'?.45:.11} stroke="#b6c0ad" strokeWidth=".8"/>)}
      <rect width="360" height="480" fill="url(#paper)" pointerEvents="none"/>
      {scenario.river&&<g>
        <path d="M0 225 Q90 217 180 230 T360 225 V255 Q270 267 180 255 T0 255Z" fill="#c6dce0"/>
        <path d="M0 240 Q90 232 180 245 T360 240" fill="none" stroke="#a9c8ce" strokeWidth="1.5" strokeDasharray="12 10"/>
        {[85,280].map(x=><g key={x}><rect x={x-18} y="216" width="36" height="50" rx="3" fill="#e1dcc7" stroke="#a9a48d"/><path d={'M'+(x-12)+' 222 v38 M'+(x+12)+' 222 v38'} stroke="#b5ac92" strokeWidth="2"/></g>)}
      </g>}
      {scenario.mountains&&<g>
        <path d="M122 177 L158 143 L191 176 L221 149 L243 176 L243 300 L219 320 L184 299 L154 321 L122 297Z" fill="#c3c6b6" stroke="#a9af9d"/>
        <path d="M122 177 L158 199 L191 176 L184 243 L219 270 L243 226 M158 199 L154 321 M184 243 L122 270 M219 270 L219 320" fill="none" stroke="#adb3a0"/>
        <path d="M158 143 L158 199 L191 176 M221 149 L219 203 L243 176" fill="#d9dccf" stroke="#b7beaa"/>
      </g>}
      {stage>0&&branch.moves.map((move,i)=>{
        const from=cities.find(c=>c.id===move.from)!,to=cities.find(c=>c.id===move.to)!;
        const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;
        const sx=from.x+ux*24,sy=from.y+uy*24,tx=to.x-ux*26,ty=to.y-uy*26;
        const path=move.air?'M'+sx+' '+sy+' Q350 230 '+tx+' '+ty:'M'+sx+' '+sy+' L'+tx+' '+ty;
        return <g key={i} className="move"><path d={path} fill="none" stroke="#f4f5ef" strokeWidth="6"/><path d={path} fill="none" stroke={colors[move.owner]} strokeWidth="2" strokeDasharray={move.air?'7 5':'3 5'} markerEnd={'url(#arrow-'+move.owner+')'}/>{!move.air&&[.4,.49,.58].map((t,j)=><circle key={j} cx={sx+(tx-sx)*t+3} cy={sy+(ty-sy)*t} r="2" fill={colors[move.owner]}/>)}</g>;
      })}
      {cities.map(city=>{
        const Role=city.role?roles[city.role]:null;
        const color=colors[city.owner];
        return <g key={city.id} transform={'translate('+city.x+' '+city.y+')'}>
          {city.role==='relay'&&<><circle r="34" fill="none" stroke="#af955c" strokeDasharray="3 5"/><circle r="27" fill="none" stroke="#af955c" opacity=".5"/></>}
          <circle r="20" fill="#f3f5ec" opacity=".9"/>
          <circle r="16" fill={city.owner==='neutral'?'#fcfcfa':color} stroke={city.owner==='neutral'?'#abb69e':color} strokeWidth="1.5"/>
          <text y="4.3" textAnchor="middle" fill={city.owner==='neutral'?'#56604f':'#fff'} fontSize="12" fontWeight="600">{city.units}</text>
          {Role&&<g transform="translate(-10 -40)"><rect x="-3" y="-2" width="26" height="24" rx="6" fill="#f4f5ee" opacity=".95"/><Role size={20} stroke={1.6} color={city.role==='relay'?'#a08445':color}/></g>}
          {city.id==='home'&&<text y="34" textAnchor="middle" fill="#497368" fontSize="8" letterSpacing="1.4">YOU</text>}
        </g>;
      })}
    </svg>
  );
}
