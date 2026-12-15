const assert = require("node:assert/strict");
const test = require("node:test");
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const { createParticleSystem } = loadTypeScript("../src/particles/system.ts");
const { createBattleEffects } = loadTypeScript("../src/particles/effects.ts");
const { createGameState } = loadTypeScript("../src/game/state.ts");
const preset = {family:"sparks",lifetime:[1,1],size:[1,1],endScale:1,aspect:1,color:[1,1,1,1],acceleration:[0,0,0],spin:[0,0]};
const spawn = x => ({position:[x,0,0],velocity:[0,0,0]});
const snapshot = system => {const a=[];system.forEach(p=>a.push({x:p.position[0], age:p.age}));return a;};
test("active indices reuse expired slots in original order and reset cleanly",()=>{
  const system=createParticleSystem(()=>0.5);
  system.emit({...preset,lifetime:[0.1,0.1]},spawn(1));
  system.emit(preset,spawn(2));
  system.emit({...preset,lifetime:[0.1,0.1]},spawn(3));
  system.advance(0.2);
  assert.deepEqual(snapshot(system).map(p=>p.x),[2]);
  system.emit(preset,spawn(4)); system.emit(preset,spawn(5));
  assert.deepEqual(snapshot(system).map(p=>p.x),[4,2,5]);
  for(let i=0;i<150;i++) system.emit(preset,spawn(i));
  assert.equal(snapshot(system).length,96);
  system.clear(); assert.equal(snapshot(system).length,0);
  system.emit(preset,{...spawn(7),initialAge:2});
  assert.equal(snapshot(system).length,0);
  system.emit(preset,{...spawn(8),initialAge:0.4});
  assert.deepEqual(snapshot(system),[{x:8,age:0.4}]);
});
test("trail samples have their own ages and agree at 30/144 FPS",()=>{
  function run(fps){
    const effects=createBattleEffects(()=>0.5);
    const shot={origin:[0,3,0],velocity:[0,5,-12],elapsed:0};
    const state=createGameState();
    effects.onGameEvent({kind:"fire",power:1,shots:1,projectile:shot});
    for(let i=1;i<=fps/2;i++){
      effects.update(1/fps,state);
      shot.elapsed=i/fps;
      effects.syncProjectile();
    }
    const items=[];
    effects.system.forEach(p=>{if(p.preset.family==="trail")items.push({z:p.position[2],age:p.age});});
    assert.equal(items.length,37);
    items.forEach(p=>assert.ok(Math.abs(p.age-(0.5+p.z/12))<=1/120+1e-6));
    assert.ok(items[0].age-items.at(-1).age>0.48);
    return items;
  }
  const a=run(30),b=run(144);
  a.forEach((p,i)=>{assert.ok(Math.abs(p.z-b[i].z)<1e-6);assert.ok(Math.abs(p.age-b[i].age)<=1/120+1e-6);});
});
