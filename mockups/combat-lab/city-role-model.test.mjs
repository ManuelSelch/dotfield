import assert from 'node:assert/strict';
import test from 'node:test';
import {newCityRoles,rearmCity,cancelRearm,sendReinforcement,tickCityRoles,armyCount} from './city-role-model.ts';
function run(state,seconds){for(let i=0;i<seconds;i++)state=tickCityRoles(state);return state;}
const city=(state,id='bridge')=>state.cities.find(c=>c.id===id);

test('in-place rearming needs no evacuation, has no immediate conversion, and changes the entire garrison at completion',()=>{
  let state=rearmCity(newCityRoles(),'bridge','raider');
  assert.equal(city(state).units,48);
  assert.equal(city(state).role,'guard');
  assert.equal(city(state).rearm.remaining,6);
  state=run(state,5);
  assert.equal(city(state).role,'guard');
  assert.equal(city(state).units,50);
  state=tickCityRoles(state);
  assert.equal(city(state).role,'raider');
  assert.equal(city(state).units,50);
  assert.equal(city(state).rearm,null);
});
test('repeated role choices cannot restart a running countdown; cancellation preserves troops and role',()=>{
  const state=rearmCity(newCityRoles(),'bridge','raider');
  assert.deepEqual(rearmCity(state,'bridge','ranged'),state);
  const cancelled=cancelRearm(state,'bridge');
  assert.equal(city(cancelled).role,'guard');
  assert.equal(city(cancelled).units,48);
  assert.equal(city(cancelled).rearm,null);
});
test('sending conserves troops, freezes the group role, and arrives after four ticks',()=>{
  let state=sendReinforcement(newCityRoles(),'east','bridge');
  assert.equal(armyCount(state),114);
  assert.equal(city(state,'east').units,18);
  assert.equal(state.transfers[0].role,'raider');
  state=run(state,3);
  assert.equal(state.transfers.length,1);
  assert.equal(city(state).units,50);
  state=tickCityRoles(state);
  assert.equal(state.transfers.length,0);
  assert.equal(city(state).units,62);
});
test('City decides adopts the destination role, without clearing it or creating mixed garrisons',()=>{
  const state=run(sendReinforcement(newCityRoles('city'),'east','bridge'),4);
  assert.equal(city(state).role,'guard');
  assert.equal(city(state).units,62);
  assert.equal(city(state).rearm,null);
});
test('Arrivals decide starts a full-city job after arrival, not a free instantaneous role change',()=>{
  let state=run(sendReinforcement(newCityRoles('arrival'),'east','bridge'),4);
  assert.equal(city(state).role,'guard');
  assert.equal(city(state).units,62);
  assert.equal(city(state).rearm.to,'raider');
  assert.equal(city(state).rearm.remaining,6);
  state=run(state,6);
  assert.equal(city(state).role,'raider');
  assert.equal(city(state).units,62);
  assert.equal(city(state).rearm,null);
});
test('arrivals never override or restart an already chosen rearm job',()=>{
  for(const rule of ['city','arrival']){
    let state=rearmCity(newCityRoles(rule),'bridge','ranged');
    state=sendReinforcement(state,'east','bridge');
    state=run(state,4);
    assert.equal(city(state).rearm.to,'ranged');
    assert.equal(city(state).rearm.remaining,2);
    assert.equal(city(state).role,'guard');
    assert.equal(city(run(state,2)).role,'ranged');
  }
});
test('role is resolved at the arrival endpoint, after a rearm completing at that endpoint',()=>{
  let state=run(rearmCity(newCityRoles('city'),'bridge','ranged'),2);
  state=sendReinforcement(state,'east','bridge');
  state=run(state,4);
  assert.equal(city(state).role,'ranged');
  assert.equal(city(state).units,62);
});
test('existing travel keeps its departure role when the source subsequently rearms',()=>{
  let state=sendReinforcement(newCityRoles(),'east','bridge');
  state=rearmCity(state,'east','guard');
  assert.equal(state.transfers[0].role,'raider');
  assert.equal(city(run(state,6),'east').role,'guard');
});
test('invalid sends and sending while rearming do nothing',()=>{
  const original=newCityRoles();
  assert.deepEqual(sendReinforcement(original,'east','east'),original);
  assert.deepEqual(sendReinforcement(original,'missing','bridge'),original);
  const busy=rearmCity(original,'east','guard');
  assert.deepEqual(sendReinforcement(busy,'east','bridge'),busy);
  const low={...original,cities:original.cities.map(c=>c.id==='east'?{...c,units:12}:c)};
  assert.deepEqual(sendReinforcement(low,'east','bridge'),low);
});
test('only production creates troops; growth stops at 50 without deleting reinforced overflow',()=>{
  let state=newCityRoles();
  state=sendReinforcement(state,'east','bridge');
  for(let i=0;i<20;i++){
    const produced=state.cities.filter(c=>c.units<50).length;
    const before=armyCount(state);
    const previous=structuredClone(state);
    const next=tickCityRoles(state);
    assert.deepEqual(state,previous);
    assert.equal(armyCount(next),before+produced);
    state=next;
  }
  assert.equal(city(state).units,62);
});
