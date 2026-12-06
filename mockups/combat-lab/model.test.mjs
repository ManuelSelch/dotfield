import assert from 'node:assert/strict';
import test from 'node:test';
import { newSkirmish, tickSkirmish, newOccupation, tickOccupation, newFlank, tickFlank, newControl, tickControl, sites } from './model.ts';

function run(state,tick,seconds){for(let i=0;i<seconds;i++)state=tick(state);return state;}

test('retreat preserves surviving troops after two exposed seconds without outgoing damage',()=>{
  let state=run(newSkirmish(),tickSkirmish,4);
  assert.equal(state.you,32);
  assert.equal(state.enemy,68);
  state=run({...state,retreat:2},tickSkirmish,2);
  assert.equal(state.escaped,24);
  assert.equal(state.you,0);
  assert.equal(state.enemy,68);
  assert.equal(state.delayed,6);
  assert.deepEqual(tickSkirmish(state),state);
});
test('holding until eliminated never produces negative or escaped troops',()=>{
  const state=run(newSkirmish(),tickSkirmish,100);
  assert.equal(state.you,0);
  assert.equal(state.enemy,44);
  assert.equal(state.escaped,0);
  assert.equal(state.time,12);
});
test('occupation takes eight seconds with either minimum or maximum garrison',()=>{
  for(const garrison of [10,60]){
    const before=run({...newOccupation(),garrison},tickOccupation,7);
    assert.equal(before.controlled,false);
    assert.equal(tickOccupation(before).controlled,true);
    assert.equal(tickOccupation(before).progress,100);
  }
});
test('unfinished occupation decays when abandoned and pauses when contested',()=>{
  const state=run(newOccupation(),tickOccupation,4);
  assert.equal(state.progress,50);
  assert.equal(run({...state,garrison:0},tickOccupation,2).progress,25);
  assert.equal(run({...state,contested:true},tickOccupation,5).progress,50);
  assert.equal(run({...state,contested:true},tickOccupation,5).controlled,false);
});
test('a secured city stays controlled when left, until explicitly recontested',()=>{
  const state=run(newOccupation(),tickOccupation,8);
  assert.equal(tickOccupation({...state,garrison:0}).controlled,true);
  const contested=tickOccupation({...state,controlled:false,contested:true});
  assert.equal(contested.controlled,false);
});
test('frontal and flanking approaches produce distinct local outcomes without erasing routed survivors',()=>{
  const frontal=run(newFlank(false),tickFlank,20);
  assert.equal(frontal.you,0);
  assert.equal(frontal.routed,false);
  const split=run(newFlank(true),tickFlank,20);
  assert.equal(split.routed,true);
  assert.equal(split.you,13);
  assert.equal(split.enemy,47);
  assert.equal(split.time,7);
  assert.deepEqual(tickFlank(split),split);
});
test('spread scores against a concentrated opponent with both armies intact',()=>{
  const state=run({...newControl(),you:'spread'},tickControl,12);
  assert.equal(state.youScore,12);
  assert.equal(state.enemyScore,0);
  const points=sites(state);
  assert.equal(points.reduce((sum,p)=>sum+p.you,0),60);
  assert.equal(points.reduce((sum,p)=>sum+p.enemy,0),90);
  assert.deepEqual(tickControl(state),state);
});
test('reacting spread can contest all three points and halt scoring',()=>{
  const state=run({...newControl(),you:'spread'},tickControl,4);
  const response=run({...state,enemy:'spread'},tickControl,20);
  assert.equal(response.youScore,4);
  assert.equal(response.enemyScore,0);
  assert.ok(sites(response).every(point=>point.owner==='contested'));
});
