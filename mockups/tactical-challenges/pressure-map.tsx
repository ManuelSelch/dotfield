import { IconBuildingFactory2 } from '@tabler/icons-react';
import { colors, region } from './battlefield';
import type { City } from './scenarios';
import { rate, type PressureModel } from './pressure-model';

export function PressureMap({model}: {model:PressureModel}) {
  const [west,east]=model.fronts;
  const cities:City[]=[
    {id:'enemy-west',x:85,y:75,units:60,owner:'enemy'},
    {id:'enemy-east',x:280,y:75,units:60,owner:'enemy'},
    {id:'west-front',x:85,y:190,units:west.active,owner:'player'},
    {id:'east-front',x:280,y:190,units:east.active,owner:'player'},
    {id:'west-bridge',x:85,y:280,units:west.staged,owner:'player'},
    {id:'east-bridge',x:280,y:280,units:east.staged,owner:'player'},
    {id:'west-output',x:48,y:370,units:0,owner:'player'},
    {id:'west-home',x:125,y:430,units:0,owner:'player'},
    {id:'east-output',x:310,y:370,units:0,owner:'player'},
    {id:'east-home',x:235,y:430,units:0,owner:'player'},
  ];
  return <svg className="battlefield pressure-map" viewBox="0 0 360 480" role="img" aria-label="Two-front allocation diagram. Army distribution and output respond to the controls; combat is not simulated.">
    <defs>{(['player','enemy'] as const).map(owner=><marker key={owner} id={'pressure-arrow-'+owner} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10Z" fill={colors[owner]}/></marker>)}</defs>
    <rect width="360" height="480" fill="#eef1e7"/>
    {cities.map(city=><polygon key={city.id} points={region(city,cities)} fill={colors[city.owner]} fillOpacity={city.owner==='enemy'?.09:.055} stroke="#b6c0ad" strokeWidth=".7"/>)}
    <path d="M0 227 Q90 217 180 230 T360 225 V253 Q270 264 180 255 T0 255Z" fill="#c6dce0"/>
    {[85,280].map(x=><g key={x}><rect x={x-18} y="216" width="36" height="50" rx="3" fill="#e1dcc7" stroke="#a9a48d"/><path d={'M'+(x-12)+' 222 v38 M'+(x+12)+' 222 v38'} stroke="#b5ac92" strokeWidth="2"/></g>)}
    {model.fronts.map((front,i)=>{
      const x=i===0?85:280;
      return <g key={front.id}>
        <text x={x} y="30" textAnchor="middle" fill="#9d6659" fontSize="8" letterSpacing="1.5">{front.id.toUpperCase()} FRONT</text>
        <path d={'M'+x+' 100 L'+x+' 162'} fill="none" stroke="#bd624e" strokeWidth="2" strokeDasharray="4 5" markerEnd="url(#pressure-arrow-enemy)"/>
        {front.assigned>0&&<path d={'M'+(x+9)+' 256 L'+(x+9)+' 217'} fill="none" stroke="#267c72" strokeWidth="2" markerEnd="url(#pressure-arrow-player)"/>}
        <path d={'M'+x+' 305 L'+x+' 338 L'+(i===0?48:310)+' 348 M'+x+' 338 L'+(i===0?125:235)+' 407'} fill="none" stroke={model.mobilization&&front.assigned>0?'#b58a62':'#8ba07f'} strokeWidth="1.5" strokeDasharray="4 5" opacity=".7"/>
      </g>;
    })}
    {cities.map(city=>{
      const output=city.id.includes('output')||city.id.includes('home');
      const front=city.id.startsWith('west')?west:east;
      return <g key={city.id} transform={'translate('+city.x+' '+city.y+')'}>
        <circle r={city.id.endsWith('-front')?20:17} fill={colors[city.owner]} stroke="#f4f5ef" strokeWidth="3"/>
        {output?<IconBuildingFactory2 size={19} x={-9.5} y={-9.5} color="#fff" stroke={1.5}/>:<text textAnchor="middle" y="4" fontSize="12" fill="white" fontWeight="600">{city.units}</text>}
        {output&&<><rect x="-28" y="23" width="56" height="18" rx="5" fill="#f7f8f2"/><text x="0" y="35" textAnchor="middle" fontSize="9" fill={model.mobilization&&front.assigned>0?'#ab7653':'#557b65'}>+{rate(front.cityOutput)}/s</text></>}
        {city.id.endsWith('-bridge')&&<text x="0" y="34" textAnchor="middle" fill="#819176" fontSize="8">STAGED</text>}
        {city.id.endsWith('-front')&&<text x="0" y="36" textAnchor="middle" fontSize="8" fill="#65785f">{model.capacity?'ACTIVE / 40':'ACTIVE'}</text>}
      </g>;
    })}
  </svg>;
}
