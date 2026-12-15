const assert = require("node:assert/strict");
const test = require("node:test");
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const { createGameState } = loadTypeScript("../src/game/state.ts");
const { forEachAmbientImpact } = loadTypeScript("../src/scene/ambient.ts");
const { createBattleEffects } = loadTypeScript("../src/particles/effects.ts");

function smoke(system) {
  const result = [];
  system.forEach(p => {
    if (p.preset.family === "smoke") result.push({position: Array.from(p.position), age:p.age});
  });
  return result;
}
function near(system, tank) {
  return smoke(system).filter(p => Math.hypot(p.position[0]-tank.x,p.position[2]-tank.z)<4);
}

test("the ambient schedule delivers each tank one impact every 14 seconds", () => {
  const {layout} = createGameState();
  function collect(step) {
    const hits=[];
    const visit = (index,point,time)=>hits.push({index,point,time});
    let start=0;
    while(start<28) {
      const end=Math.min(28,start+step);
      forEachAmbientImpact(layout,start,end,visit);
      start=end;
    }
    return hits.sort((a,b)=>a.time-b.time);
  }
  const hits=collect(1/30);
  assert.deepEqual(hits,collect(1/144));
  assert.equal(hits.length,12);
  assert.equal(hits[0].index,3);
  assert.ok(Math.abs(hits[0].time-0.95)<1e-9);
  for(let i=0;i<6;i++) {
    const visits=hits.filter(hit=>hit.index===i);
    assert.equal(visits.length,2);
    assert.ok(Math.abs(visits[1].time-visits[0].time-14)<1e-9);
    assert.deepEqual(visits[0].point,[layout.parkedTanks[i].x,1.4,layout.parkedTanks[i].z]);
  }
});

test("smoke begins at each hit, fully dissipates before the next, and never changes gameplay",()=>{
  function simulate(fps) {
    const state=createGameState();
    const before=structuredClone(state);
    const effects=createBattleEffects(()=>0.5);
    const hits=[];
    forEachAmbientImpact(state.layout,0,14,(index,point,time)=>hits.push({index,time}));
    const seen=new Set();
    const cleared=new Set();
    for(let i=1;i<=20*fps;i++) {
      effects.update(1/fps,state);
      const t=i/fps;
      if(t<0.9) assert.equal(smoke(effects.system).length,0);
      for(const {index,time} of hits) {
        const tank=state.layout.parkedTanks[index];
        if(t>=time+0.15 && t<=time+0.4) {
          assert.ok(near(effects.system,tank).length>0);
          seen.add(index);
        }
        if(t>=time+5.1 && t<=time+5.4) {
          assert.equal(near(effects.system,tank).length,0);
          cleared.add(index);
        }
      }
    }
    assert.equal(seen.size,6);
    assert.equal(cleared.size,6);
    assert.deepEqual(state,before);
    const result=smoke(effects.system);
    effects.onGameEvent({kind:"reset",seed:state.layout.seed});
    assert.equal(smoke(effects.system).length,0);
    effects.update(0.5,state);
    assert.equal(smoke(effects.system).length,0);
    return result;
  }
  assert.deepEqual(simulate(30),simulate(144));
});
