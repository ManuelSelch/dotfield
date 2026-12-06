import assert from 'node:assert/strict';
import test from 'node:test';
import {newBattle,sendArmy,chooseRole,tickBattle,resolveArrival,armyTotal,legalTargets} from './model.ts';
const city=(s,id)=>s.cities.find(c=>c.id===id);
const run=(s,n)=>{for(let i=0;i<n;i++)s=tickBattle(s);return s;};
test('dispatch conserves troops, leaves one, and locks the departure role',()=>{
  let s=newBattle('hold');
  const before=armyTotal(s,'player');
  s=sendArmy(s,'west','west-pass',20,'player');
  assert.equal(armyTotal(s,'player'),before);
  assert.equal(city(s,'west').units,20);
  assert.equal(s.armies[0].role,'ranged');
  s=chooseRole(s,'west','guard','player');
  assert.equal(s.armies[0].role,'ranged');
  assert.equal(sendArmy(s,'west','west-pass',10,'player'),s);
});
test('orders enforce ownership, adjacency, amount and self target',()=>{
  const s=newBattle('hold');
  for(const [a,b,n,owner] of [['west','north-west',10,'player'],['west','west',10,'player'],['north-west','fort',10,'player'],['west','west-pass',40,'player'],['west','west-pass',0,'player']])
    assert.equal(sendArmy(s,a,b,n,owner),s);
  assert.ok(legalTargets(s,'west').includes('west-pass'));
});
test('friendly arrivals decide the next role without resetting an existing job',()=>{
  let s=newBattle('hold');
  s=resolveArrival(s,{id:1,source:'east',target:'west',owner:'player',role:'raider',units:12,remaining:0,duration:4});
  assert.equal(city(s,'west').units,52);
  assert.equal(city(s,'west').role,'ranged');
  assert.deepEqual(city(s,'west').rearm,{role:'raider',left:6});
  s=resolveArrival(s,{id:2,source:'east',target:'west',owner:'player',role:'guard',units:5,remaining:0,duration:4});
  assert.deepEqual(city(s,'west').rearm,{role:'raider',left:6});
  assert.equal(city(run(s,6),'west').role,'raider');
});
test('rearming preserves strength and switches production at completion',()=>{
  let s=chooseRole(newBattle('hold'),'west','guard','player');
  s=run(s,5);
  assert.equal(city(s,'west').role,'ranged');
  assert.equal(city(s,'west').units,45);
  s=tickBattle(s);
  assert.equal(city(s,'west').role,'guard');
  assert.equal(city(s,'west').units,46);
});
test('counter roles change outcomes; captures inherit attacker role and clear jobs',()=>{
  const initial=newBattle('hold');
  const base={...initial,cities:initial.cities.map(c=>c.id==='fort'?{...c,role:'guard',units:30,rearm:{role:'raider',left:3}}:c)};
  const arrival={id:1,source:'west-pass',target:'fort',owner:'player',role:'ranged',units:20,remaining:0,duration:4};
  const favorable=resolveArrival(base,arrival);
  assert.equal(city(favorable,'fort').owner,'player');
  assert.equal(city(favorable,'fort').role,'ranged');
  assert.equal(city(favorable,'fort').units,5);
  assert.equal(city(favorable,'fort').rearm,null);
  const bad=resolveArrival(base,{...arrival,role:'raider'});
  assert.equal(city(bad,'fort').owner,'enemy');
  assert.equal(city(bad,'fort').units,20);
});
test('tie retains owner at zero and no troops are duplicated',()=>{
  let s=newBattle('hold');
  s={...s,cities:s.cities.map(c=>c.id==='fort'?{...c,role:'guard',units:20}:c)};
  s=resolveArrival(s,{id:1,source:'west-pass',target:'fort',owner:'player',role:'guard',units:20,remaining:0,duration:4});
  assert.equal(city(s,'fort').units,0);
  assert.equal(city(s,'fort').owner,'enemy');
});
test('travel reaches endpoint on schedule, simulation is immutable, production caps',()=>{
  const original=newBattle('hold');
  let s=sendArmy(original,'west','west-pass',20,'player');
  const duration=s.armies[0].duration;
  s=run(s,duration-1);
  assert.equal(s.armies.length,1);
  s=tickBattle(s);
  assert.equal(s.armies.length,0);
  assert.equal(city(s,'west-pass').owner,'player');
  assert.equal(city(original,'west').units,40);
  s=run(s,100);
  assert.ok(s.cities.every(c=>c.units<=50));
});
test('reactive opponent uses legal public commands and responds within bounded time',()=>{
  let s=newBattle('reactive');
  s=run(s,30);
  assert.ok(s.stats.enemyOrders>0);
  assert.ok(s.stats.enemyRearms>0);
  assert.ok(s.cities.every(c=>Number.isInteger(c.units)&&c.units>=0));
});
test('outcomes freeze the model and commands after victory do nothing',()=>{
  let s=newBattle('hold');
  s={...s,cities:s.cities.map(c=>c.owner==='enemy'?{...c,owner:'player'}:c)};
  s=tickBattle(s);
  assert.equal(s.outcome,'victory');
  assert.equal(tickBattle(s),s);
  assert.equal(chooseRole(s,'west','guard','player'),s);
  assert.equal(sendArmy(s,'west','west-pass',10,'player'),s);
});
