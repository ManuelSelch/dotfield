export type Mechanic = 'mobilization' | 'capacity' | 'combined';
export type Front = 'west' | 'east';
export interface RuleStudy {
  id: Mechanic;
  title: string;
  subtitle: string;
  question: string;
  rule: string;
  limitation: string;
}
export const studies: RuleStudy[] = [
  {id:'mobilization',title:'Mobilization',subtitle:'Attack or produce',question:'Can you afford to keep both offensives running?',rule:'A full sustained offensive reduces its two supporting cities to 25% production. Stopping the offensive restores output; there is no recovery timer in this study.',limitation:'Does this change your plan, or just reward waiting? A larger economy might still afford both fronts. The size of the penalty is untested.'},
  {id:'capacity',title:'Local capacity',subtitle:'Strength has a footprint',question:'Does a local limit create a choice, or only a queue?',rule:'Each bridgehead can field 40 troops at once. Extra assigned troops wait in rear staging. They are not destroyed, and can replace losses.',limitation:'This may simply delay the same victory. If feeding both bridges still solves the match, reject capacity as the main fix.'},
  {id:'combined',title:'Two-front test',subtitle:'Try both constraints',question:'You have twice the mobile army. What does attacking everywhere cost?',rule:'Only 40 troops per bridgehead are locally active. All troops committed to a sustained offensive still count toward its production penalty, including rear staging.',limitation:'You still have more reserves. This model does not prove a comeback is possible or remove the value of having the largest army.'}
];
export interface PressureInput { mechanic:Mechanic; proposed:boolean; west:number; east:number }
export function pressureModel(input: PressureInput) {
  const capacity=input.proposed&&(input.mechanic==='capacity'||input.mechanic==='combined');
  const mobilization=input.proposed&&(input.mechanic==='mobilization'||input.mechanic==='combined');
  const fronts = (['west','east'] as const).map(id=>{
    const assigned=input[id];
    const active=capacity?Math.min(40,assigned):assigned;
    const staged=assigned-active;
    const output=2*(mobilization?1-.75*Math.min(1,assigned/120):1);
    return {id,assigned,active,staged,output,cityOutput:output/2};
  });
  return {capacity,mobilization,fronts,reserve:240-input.west-input.east,output:fronts.reduce((sum,f)=>sum+f.output,0)};
}
export type PressureModel = ReturnType<typeof pressureModel>;
export const rate=(value:number)=>Number.isInteger(value)?String(value):value.toFixed(2).replace(/0$/,'');
