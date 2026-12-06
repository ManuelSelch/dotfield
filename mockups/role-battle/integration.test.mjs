import assert from 'node:assert/strict';
import test from 'node:test';
import {newBattle,tickBattle,sendArmy,chooseRole,resolveArrival,legalTargets,counterTo,multiplier} from './model.ts';

test('a faction with no cities survives while a launched force can still capture',()=>{
  let s=newBattle('hold');
  s={...s,cities:s.cities.map(c=>c.owner==='enemy'?{...c,owner:'neutral'}:c),armies:[{id:1,source:'north-west',target:'west',owner:'enemy',role:'guard',units:100,remaining:2,duration:4}],nextId:2};
  s=tickBattle(s);
  assert.equal(s.outcome,'playing');
  s=tickBattle(s);
  assert.equal(s.cities.find(c=>c.id==='west').owner,'enemy');
  assert.equal(s.outcome,'playing');
});
test('arrival reads the changed owner of a target, not its owner at departure',()=>{
  let s=newBattle('hold');
  s=sendArmy(s,'west','west-pass',30,'player');
  s={...s,cities:s.cities.map(c=>c.id==='west-pass'?{...c,owner:'enemy',role:'raider',units:40}:c)};
  const duration=s.armies[0].duration;
  for(let i=0;i<duration;i++)s=tickBattle(s);
  assert.equal(s.cities.find(c=>c.id==='west-pass').owner,'enemy');
});
test('active change completes before a same-endpoint friendly arrival starts a different change',()=>{
  let s=newBattle('hold');
  s={...s,cities:s.cities.map(c=>c.id==='west'?{...c,rearm:{role:'guard',left:1}}:c),armies:[{id:1,source:'east',target:'west',owner:'player',role:'raider',units:12,remaining:1,duration:4}]};
  s=tickBattle(s);
  const city=s.cities.find(c=>c.id==='west');
  assert.equal(city.role,'guard');
  assert.deepEqual(city.rearm,{role:'raider',left:6});
});
test('pure combat is faction symmetric for every role matchup and bounded troop counts',()=>{
  for(const a of ['guard','ranged','raider'])for(const d of ['guard','ranged','raider'])for(const count of [1,5,20,60]){
    const results=[];
    for(const side of ['player','enemy']){
      const defending=side==='player'?'enemy':'player';
      let s=newBattle('hold');
      s={...s,cities:s.cities.map(c=>c.id==='fort'?{...c,owner:defending,role:d,units:30}:c)};
      s=resolveArrival(s,{id:1,source:'west-pass',target:'fort',owner:side,role:a,units:count,remaining:0,duration:4});
      const c=s.cities.find(c=>c.id==='fort');
      results.push({captured:c.owner===side,units:c.units,role:c.role});
      assert.ok(Number.isInteger(c.units)&&c.units>=0);
    }
    assert.deepEqual(results[0],results[1]);
  }
});
test('Hold opponent produces without dispatch or conversion decisions',()=>{
  let s=newBattle('hold');
  for(let i=0;i<30;i++)s=tickBattle(s);
  assert.equal(s.stats.enemyOrders,0);
  assert.equal(s.stats.enemyRearms,0);
  assert.equal(s.cities.find(c=>c.id==='fort').units,50);
});
test('responding opponent can finish against an idle player rather than only reshuffling roles',()=>{
  let s=newBattle('reactive');
  for(let i=0;i<180&&s.outcome==='playing';i++)s=tickBattle(s);
  assert.equal(s.outcome,'defeat');
  assert.ok(s.stats.enemyOrders>s.stats.enemyRearms);
});
test('bounded two-controller play preserves legal roles, integers, deterministic state and commands',()=>{
  function exercise(){
    let s=newBattle('reactive');
    for(let i=0;i<240&&s.outcome==='playing';i++){
      if(i%3===0){
        for(const city of s.cities.filter(c=>c.owner==='player')){
          if(city.rearm)continue;
          const target=legalTargets(s,city.id).map(id=>s.cities.find(c=>c.id===id)).find(c=>c.owner!=='player');
          if(!target)continue;
          if(city.role!==counterTo[target.role]){s=chooseRole(s,city.id,counterTo[target.role],'player');break;}
          if(city.units>20){s=sendArmy(s,city.id,target.id,Math.floor((city.units-1)*.8),'player');break;}
        }
      }
      const before=structuredClone(s);
      const next=tickBattle(s);
      assert.deepEqual(s,before);
      s=next;
      for(const city of s.cities){
        assert.ok(Number.isInteger(city.units)&&city.units>=0);
        assert.ok(['guard','ranged','raider'].includes(city.role));
        if(city.rearm)assert.ok(city.rearm.left>=1&&city.rearm.left<=6);
      }
      for(const army of s.armies){
        assert.ok(Number.isInteger(army.units)&&army.units>0);
        assert.ok(army.remaining>=1&&army.remaining<=army.duration);
        assert.ok(legalTargets(s,army.source).includes(army.target));
      }
    }
    return s;
  }
  const first=exercise();
  assert.ok(first.stats.enemyOrders>0);
  assert.ok(first.stats.enemyRearms>0);
  assert.deepEqual(exercise(),first);
  assert.equal(multiplier('ranged','guard'),2);
});
