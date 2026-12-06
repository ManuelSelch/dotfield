import { IconFlag, IconShield, IconBow, IconBolt } from '@tabler/icons-react';
export type Owner='player'|'enemy'|'neutral'|'contested';
export interface Node {id:string;x:number;y:number;owner:Owner;units?:number;label?:string;progress?:number;flag?:boolean;troopRole?:'guard'|'ranged'|'raider'}
export interface Route {from:string;to:string;owner:'player'|'enemy';retreat?:boolean}
const color:Record<Owner,string>={player:'#267c72',enemy:'#bd624e',neutral:'#a7b49c',contested:'#b59258'};
function cell(city:Node,cities:Node[]){
  let polygon=[[0,0],[360,0],[360,480],[0,480]];
  for(const other of cities){
    if(city.id===other.id)continue;
    const nx=other.x-city.x,ny=other.y-city.y,limit=(other.x**2+other.y**2-city.x**2-city.y**2)/2,result:number[][]=[];
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length],da=a[0]*nx+a[1]*ny-limit,db=b[0]*nx+b[1]*ny-limit;
      if(da<=0)result.push(a);
      if((da<=0)!==(db<=0)){const t=da/(da-db);result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
    }polygon=result;
  }return polygon.map(p=>p.join(',')).join(' ');
}
export function Arena({nodes,routes=[],caption,children,onSelect,selected}:{nodes:Node[];routes?:Route[];caption:string;children?:React.ReactNode;onSelect?:(id:string)=>void;selected?:string}){
  return <div className="arena-frame"><svg viewBox="0 0 360 480" role={onSelect?'group':'img'} aria-label={caption}>
    <defs><pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".6" fill="#9eaa90" opacity=".2"/></pattern>{(['player','enemy'] as const).map(owner=><marker key={owner} id={'tip-'+owner} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10Z" fill={color[owner]}/></marker>)}</defs>
    <rect width="360" height="480" fill="#eef1e7"/>
    {nodes.map(node=><polygon key={node.id} points={cell(node,nodes)} fill={color[node.owner]} fillOpacity={node.owner==='neutral'?.025:.095} stroke="#bac4b0" strokeWidth=".8"/>)}
    <rect width="360" height="480" fill="url(#dots)"/>
    {routes.map((route,i)=>{const a=nodes.find(n=>n.id===route.from)!,b=nodes.find(n=>n.id===route.to)!,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),x=a.x+dx/len*30,y=a.y+dy/len*30,tx=b.x-dx/len*32,ty=b.y-dy/len*32;return <g key={i}><path d={'M'+x+' '+y+' L'+tx+' '+ty} stroke="#f4f5ef" strokeWidth="6"/><path d={'M'+x+' '+y+' L'+tx+' '+ty} stroke={color[route.owner]} strokeWidth="2" strokeDasharray={route.retreat?'7 5':'3 5'} markerEnd={'url(#tip-'+route.owner+')'}/></g>;})}
    {nodes.map(node=><g key={node.id} transform={'translate('+node.x+' '+node.y+')'} className={onSelect&&node.owner==='player'?'selectable-city':''} role={onSelect&&node.owner==='player'?'button':undefined} tabIndex={onSelect&&node.owner==='player'?0:undefined} aria-label={onSelect&&node.owner==='player'?'Select '+node.label:undefined} aria-pressed={onSelect&&node.owner==='player'?selected===node.id:undefined} onClick={()=>{if(node.owner==='player')onSelect?.(node.id);}} onKeyDown={event=>{if(onSelect&&node.owner==='player'&&(event.key==='Enter'||event.key===' ')){event.preventDefault();onSelect(node.id);}}}>
      {selected===node.id&&<circle r="35" fill="none" stroke="#267c72" strokeWidth="1.5" strokeDasharray="4 4"/>}
      {node.troopRole&&<g transform="translate(-9 -44)">{node.troopRole==='guard'?<IconShield size={18} color={color[node.owner]} stroke={1.6}/>:node.troopRole==='ranged'?<IconBow size={18} color={color[node.owner]} stroke={1.6}/>:<IconBolt size={18} color={color[node.owner]} stroke={1.6}/>}</g>}
      {node.flag&&<><circle r="35" fill="none" stroke="#ad995f" strokeDasharray="3 5"/><IconFlag size={19} x={-9.5} y={-55} color="#a28d54" stroke={1.5}/></>}
      {node.progress!==undefined&&<><circle r="29" fill="none" stroke="#d1d8c8" strokeWidth="4"/><circle r="29" fill="none" stroke="#267c72" strokeWidth="4" strokeDasharray={node.progress/100*182.21+' 182.21'} transform="rotate(-90)"/></>}
      <circle r="21" fill={node.owner==='neutral'?'#fbfcf6':color[node.owner]} stroke={node.owner==='neutral'?'#b4bfa7':'#f1f4e9'} strokeWidth="2.5"/>
      <text y="5" textAnchor="middle" fill={node.owner==='neutral'?'#6c7d60':'#fff'} fontSize="13" fontWeight="550">{node.units??'—'}</text>
      {node.label&&<><rect x="-72" y="33" width="144" height="19" rx="6" fill="#f3f5ed" opacity=".92"/><text y="46" textAnchor="middle" fill="#708269" fontSize="9">{node.label}</text></>}
    </g>)}
    {children}
  </svg></div>;
}
