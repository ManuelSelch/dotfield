import assert from 'node:assert/strict';
import test from 'node:test';
import {
  newCapture,tickCapture,capturePhase,reinforceCapture,newManeuver,tickManeuver,
  newMovingControl,orderControl,tickMovingControl,controlPresence,
  newRoleBattle,tickRoleBattle,total,effectiveness,roleArmy
} from './revised-model.ts';

function run(state,tick,seconds){for(let i=0;i<seconds;i++)state=tick(state);return state;}

test('capture starts with a command, keeps the old battle exchange, and only then occupies',()=>{
  let state=newCapture();
  assert.equal(capturePhase(state),'Ready');
  assert.deepEqual(tickCapture(state),state);
  state=run({...state,committed:true},tickCapture,4);
  assert.equal(state.attackers,40);
  assert.equal(state.defenders,0);
  assert.equal(state.progress,0);
  assert.equal(capturePhase(state),'Occupying');
  assert.equal(run(state,tickCapture,7).captured,false);
  assert.equal(run(state,tickCapture,8).captured,true);
});
test('minimum and full occupation forces take the same time and spend no further troops',()=>{
  const ready=run({...newCapture(),committed:true},tickCapture,4);
  for(const garrison of [10,40]){
    const state=run({...ready,garrison},tickCapture,8);
    assert.equal(state.captured,true);
    assert.equal(state.attackers,40);
    assert.equal(state.garrison,garrison);
  }
});
test('abandoning unfinished capture decays it; enemy reinforcements pause it for a real battle phase',()=>{
  let state=run({...newCapture(),committed:true},tickCapture,8);
  assert.equal(state.progress,50);
  assert.equal(tickCapture({...state,garrison:0}).progress,37.5);
  state=reinforceCapture(state);
  assert.equal(state.defenders,10);
  assert.equal(state.enemyReserve,30);
  const fighting=tickCapture(state);
  assert.equal(fighting.progress,50);
  assert.equal(fighting.defenders,5);
  assert.equal(fighting.attackers,35);
});
test('reinforcement controls cannot invent unlimited troops or modify a finished capture',()=>{
  let state={...newCapture(),committed:true};
  for(let i=0;i<10;i++)state=reinforceCapture(state);
  assert.equal(state.enemyReserve,0);
  assert.equal(state.defenders,60);
  const captured=run({...newCapture(),committed:true},tickCapture,12);
  assert.deepEqual(reinforceCapture(captured),captured);
});
test('flank only applies after arrival, and a covering defender prevents the morale shortcut',()=>{
  const early=run(newManeuver(true,'hold'),tickManeuver,3);
  assert.equal(early.morale,94);
  assert.equal(tickManeuver(early).morale,69);
  const open=run(newManeuver(true,'hold'),tickManeuver,20);
  assert.equal(open.routed,true);
  assert.equal(open.enemy,47);
  assert.equal(open.you,13);
  const covered=run(newManeuver(true,'cover'),tickManeuver,20);
  assert.equal(covered.routed,false);
  assert.equal(covered.you,0);
  assert.ok(covered.enemy>0);
});
test('moving deployment preserves troops including in-transit forces and can return them',()=>{
  let state=orderControl(newMovingControl(),'you','spread');
  assert.equal(state.you.reduce((a,b)=>a+b,0),20);
  assert.equal(state.youTransit,4);
  assert.deepEqual(orderControl(state,'you','stack'),state);
  for(let i=0;i<4;i++){
    assert.equal(state.you.reduce((a,b)=>a+b,0)+(state.youTransit>0?40:0),60);
    state=tickMovingControl(state);
  }
  assert.deepEqual(state.you,[20,20,20]);
  assert.equal(state.youScore,0);
  state=orderControl(state,'you','stack');
  state=run(state,tickMovingControl,4);
  assert.deepEqual(state.you,[60,0,0]);
});
test('new arrivals score only on the following interval; immediate enemy response can stop scoring',()=>{
  let state=orderControl(newMovingControl(),'you','spread');
  state=run(state,tickMovingControl,4);
  assert.equal(state.youScore,0);
  assert.equal(tickMovingControl(state).youScore,1);
  let immediate=orderControl(orderControl(newMovingControl(),'you','spread'),'enemy','spread');
  immediate=run(immediate,tickMovingControl,30);
  assert.equal(immediate.youScore,0);
  assert.equal(immediate.enemyScore,0);
  assert.ok(controlPresence(immediate).every(p=>p.owner==='contested'));
});
test('a late response permits a score win, but never destroys or duplicates either army',()=>{
  let state=run(orderControl(newMovingControl(),'you','spread'),tickMovingControl,13);
  assert.equal(state.youScore,9);
  state=orderControl(state,'enemy','spread');
  state=run(state,tickMovingControl,4);
  assert.equal(state.youScore,12);
  assert.equal(state.enemy.reduce((a,b)=>a+b,0)+(state.enemyTransit>0?60:0),90);
  assert.deepEqual(tickMovingControl(state),state);
  assert.deepEqual(orderControl(state,'you','stack'),state);
});
test('counter cycle has symmetric advantages; 1:1 comparison still favors 90 over 60',()=>{
  assert.equal(effectiveness(roleArmy(60,'ranged'),roleArmy(90,'guard')),2);
  assert.equal(effectiveness(roleArmy(90,'guard'),roleArmy(60,'ranged')),.5);
  const baseline=run(newRoleBattle('ranged','guard','linear'),tickRoleBattle,100);
  assert.equal(total(baseline.you),0);
  assert.equal(total(baseline.enemy),30);
  const favorable=run(newRoleBattle('ranged','guard'),tickRoleBattle,100);
  assert.equal(total(favorable.enemy),0);
  assert.equal(total(favorable.you),36);
  const countered=run(newRoleBattle('ranged','raider'),tickRoleBattle,100);
  assert.equal(total(countered.you),0);
  assert.ok(total(countered.enemy)>0);
});
test('all supported compositions retain integer nonnegative troop counts and reach a terminal state',()=>{
  for(const a of ['guard','ranged','raider','balanced'])for(const b of ['guard','ranged','raider','balanced'])for(const mode of ['linear','roles']){
    let state=newRoleBattle(a,b,mode);
    for(let i=0;i<150;i++){
      const before=state;
      state=tickRoleBattle(state);
      for(const army of [state.you,state.enemy])for(const amount of Object.values(army))assert.ok(Number.isInteger(amount)&&amount>=0);
      assert.ok(total(state.you)<=total(before.you));
      assert.ok(total(state.enemy)<=total(before.enemy));
    }
    assert.ok(total(state.you)===0||total(state.enemy)===0);
    assert.deepEqual(tickRoleBattle(state),state);
  }
});
