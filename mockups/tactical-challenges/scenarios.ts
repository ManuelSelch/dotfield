export type Owner = 'player' | 'enemy' | 'neutral' | 'rival';
export interface City { id: string; x: number; y: number; units: number; owner: Owner; role?: 'factory' | 'defender' | 'airfield' | 'relay' }
export interface Move { from: string; to: string; owner: Owner; air?: boolean }
export interface Plan { label: string; question: string; consequence: string; moves: Move[]; changes: Record<string, Partial<City>> }
export interface Scenario { id: string; title: string; verb: string; duration: string; objective: string; premise: string; cities: City[]; river?: boolean; mountains?: boolean; plans: [Plan, Plan]; note: string }
const c = (id: string, x: number, y: number, units: number, owner: Owner = 'neutral', role?: City['role']): City => ({id,x,y,units,owner,role});
export const scenarios: Scenario[] = [
  {
    id:'race', title:'Race', verb:'Control', duration:'2–3 min', objective:'Hold the Relay for 60 seconds.',
    premise:'The center scores immediately. The flanks give you the economy to take it back.',
    cities:[c('home',180,410,36,'player'),c('left',72,325,10),c('right',288,325,10),c('relay',180,240,12,'neutral','relay'),c('west',65,180,14,'neutral','factory'),c('east',295,180,14,'neutral','factory'),c('enemy',180,65,36,'enemy')],
    plans:[
      {label:'Rush the Relay',question:'Can you keep what you take?',consequence:'You score first, but the enemy captures a Factory. The next wave will be larger.',moves:[{from:'home',to:'relay',owner:'player'},{from:'enemy',to:'east',owner:'enemy'}],changes:{home:{units:8},relay:{owner:'player',units:15},east:{owner:'enemy',units:18},enemy:{units:8}}},
      {label:'Build on the flank',question:'How much of a head start is too much?',consequence:'You gain production while the enemy starts scoring. Your counterattack has to arrive in time.',moves:[{from:'home',to:'left',owner:'player'},{from:'left',to:'west',owner:'player'},{from:'enemy',to:'relay',owner:'enemy'}],changes:{home:{units:10},left:{owner:'player',units:8},west:{owner:'player',units:16},relay:{owner:'enemy',units:18},enemy:{units:8}}}
    ], note:'Immediate activation and a shorter cumulative Relay target; existing objective rules.'
  },
  {
    id:'breakthrough',title:'Breakthrough',verb:'Breach',duration:'3–5 min',objective:'Break the line. Conquer the far bank.',
    premise:'Two crossings. One is close and fortified; the other costs you time.',
    river:true,
    cities:[c('home',100,410,42,'player'),c('supply',260,400,32,'player'),c('near',85,285,8),c('far',280,285,8),c('fort',85,195,36,'enemy','defender'),c('weak',280,195,16,'enemy'),c('factory',185,120,14,'neutral','factory'),c('enemy',150,55,32,'enemy')],
    plans:[
      {label:'Force the near bridge',question:'Commit now, or wait for reinforcements?',consequence:'Your army is concentrated at the fortified crossing. The enemy can reinforce the same narrow front.',moves:[{from:'home',to:'near',owner:'player'},{from:'supply',to:'near',owner:'player'},{from:'near',to:'fort',owner:'player'},{from:'enemy',to:'fort',owner:'enemy'}],changes:{home:{units:8},supply:{units:8},near:{owner:'player',units:38},fort:{units:29}}},
      {label:'Take the long crossing',question:'Can a foothold become a second front?',consequence:'You secure the weaker bridgehead, but leave your near flank thin. The Factory is now within reach.',moves:[{from:'supply',to:'far',owner:'player'},{from:'far',to:'weak',owner:'player'},{from:'home',to:'near',owner:'player'}],changes:{home:{units:12},supply:{units:8},near:{owner:'player',units:10},far:{owner:'player',units:8},weak:{owner:'player',units:12}}}
    ],note:'Authored river geometry, exclusive Defender role, ordinary conquest. Fort shields charge over time.'
  },
  {
    id:'comeback',title:'Comeback',verb:'Outmaneuver',duration:'3–5 min',objective:'Turn a foothold into a comeback.',
    premise:'Their economy is larger. Your aircraft can reach what their ground army cannot.',
    mountains:true,
    cities:[c('home',70,405,30,'player'),c('airfield',270,405,55,'player','airfield'),c('pass',70,285,12),c('rear',285,130,16,'enemy','factory'),c('enemy',85,65,36,'enemy'),c('front',75,185,28,'enemy'),c('east',280,65,20,'enemy'),c('refuge',280,280,8)],
    plans:[
      {label:'Strike their Factory',question:'Trade safety for a new foothold?',consequence:'Your flight opens a rear front. Home is exposed while the aircraft returns.',moves:[{from:'airfield',to:'rear',owner:'player',air:true},{from:'front',to:'pass',owner:'enemy'}],changes:{airfield:{units:8},rear:{owner:'player',units:22},pass:{owner:'enemy',units:16},home:{units:24}}},
      {label:'Secure home first',question:'Will safety cost your best opportunity?',consequence:'The airlift strengthens home. You can resist the push, but the enemy Factory keeps producing.',moves:[{from:'airfield',to:'home',owner:'player',air:true},{from:'home',to:'pass',owner:'player'},{from:'rear',to:'east',owner:'enemy'}],changes:{airfield:{units:8},home:{units:48},pass:{owner:'player',units:20},east:{units:38}}}
    ],note:'Supplied Airfield, 20-second preparation, terrain-crossing flight. The decision snapshot begins after preparation.'
  },
  {
    id:'knife-fight',title:'Knife Fight',verb:'Time',duration:'1–2 min',objective:'Win the opening exchange.',
    premise:'Small field. Large armies. Every attack leaves somewhere else exposed.',
    cities:[c('home',110,355,50,'player'),c('support',255,330,38,'player'),c('center',180,240,10),c('enemy',250,125,50,'enemy'),c('enemy-wing',90,145,38,'enemy'),c('flank',310,240,12)],
    plans:[
      {label:'Meet the attack',question:'Where should the armies collide?',consequence:'Opposing troops meet in transit. Your support city stays strong enough to answer a second attack.',moves:[{from:'home',to:'enemy-wing',owner:'player'},{from:'enemy-wing',to:'home',owner:'enemy'},{from:'enemy',to:'center',owner:'enemy'}],changes:{home:{units:10},'enemy-wing':{units:8},center:{owner:'enemy',units:20}}},
      {label:'Concentrate, then strike',question:'Can your exposed city hold long enough?',consequence:'You gather one large army. The enemy takes the center while your launch is delayed.',moves:[{from:'support',to:'home',owner:'player'},{from:'enemy',to:'center',owner:'enemy'},{from:'home',to:'enemy-wing',owner:'player'}],changes:{home:{units:65},support:{units:8},center:{owner:'enemy',units:20}}}
    ],note:'Existing collisions and batch launches. Deliberately skips most neutral expansion.'
  },
  {
    id:'third-party',title:'Third Party',verb:'Exploit',duration:'3–4 min',objective:'Let them fight. Choose your moment.',
    premise:'Two stronger factions contest the center. Your smaller army starts on the flank.',
    cities:[c('home',180,410,30,'player'),c('supply',70,335,10),c('flank',290,320,10),c('factory',180,220,14,'neutral','factory'),c('enemy',65,95,48,'enemy'),c('red-front',75,200,30,'enemy'),c('rival',295,95,48,'rival'),c('purple-front',285,200,30,'rival')],
    plans:[
      {label:'Steal the center',question:'Can you arrive after they spend their armies?',consequence:'You take a depleted Factory, but both rivals can reach you. A good steal is not yet a safe position.',moves:[{from:'red-front',to:'factory',owner:'enemy'},{from:'purple-front',to:'factory',owner:'rival'},{from:'home',to:'factory',owner:'player'}],changes:{home:{units:8},factory:{owner:'player',units:12},'red-front':{units:8},'purple-front':{units:8}}},
      {label:'Grow around the edge',question:'How long can you ignore the leader?',consequence:'You secure two expansion cities. The red faction wins the Factory and becomes the next threat.',moves:[{from:'home',to:'supply',owner:'player'},{from:'home',to:'flank',owner:'player'},{from:'red-front',to:'factory',owner:'enemy'}],changes:{home:{units:8},supply:{owner:'player',units:12},flank:{owner:'player',units:10},factory:{owner:'enemy',units:20}}}
    ],note:'Independent factions, not an alliance. Enemy-versus-enemy pressure is authored here, not guaranteed by current AI.'
  }
];
