const assert = require("node:assert/strict");
const test = require("node:test");
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const { steerVelocity } = loadTypeScript("../src/particles/steering.ts");
const { createParticleSystem } = loadTypeScript("../src/particles/system.ts");
const { createBattleEffects } = loadTypeScript("../src/particles/effects.ts");
const { createGameState } = loadTypeScript("../src/game/state.ts");

function particles(system, family) {
  const result = [];
  system.forEach(p => { if (p.preset.family === family) result.push({
    position: Array.from(p.position), color: Array.from(p.preset.color), age: p.age,
  }); });
  return result;
}

test("Seek keeps speed; Arrive brakes near the destination; neither overshoots", () => {
  const out = [0, 0, 0];
  const steering = { target: [0, 0, 0], maxSpeed: 3.2, timeToTarget: 0.65 };
  steerVelocity(out, [1, 0, 0], { ...steering, kind: "seek" }, 1 / 120);
  assert.equal(out[0], -3.2);
  steerVelocity(out, [1, 0, 0], { ...steering, kind: "arrive" }, 1 / 120);
  assert.ok(Math.abs(out[0] + 1 / 0.65) < 1e-9);
  steerVelocity(out, [0.01, 0, 0], { ...steering, kind: "seek" }, 1 / 120);
  assert.ok(Math.abs(out[0] / 120 + 0.01) < 1e-9);
  steerVelocity(out, [0, 0, 0], { ...steering, kind: "arrive" }, 1 / 120);
  assert.deepEqual(out, [0, 0, 0]);
});

test("kinematic particles converge without overshoot at both frame rates", () => {
  const preset = { family: "swarm", lifetime: [3,3], size: [1,1], endScale: 1, aspect: 1,
    color: [1,1,1,1], acceleration: [0,-10,0], spin: [0,0] };
  function simulate(fps) {
    const system = createParticleSystem(() => 0.5);
    for (const kind of ["seek", "arrive"]) system.emit(preset, {
      position: [2,0,0], velocity: [0,0,0], steering: {kind, target: [0,0,0], maxSpeed: 3.2},
    });
    for (let i=0; i<fps; i++) system.advance(1/fps);
    const result = particles(system,"swarm");
    assert.ok(Math.abs(result[0].position[0]) < 1e-6);
    assert.ok(result[1].position[0] > 0 && result[1].position[0] < 0.5);
    assert.equal(result[0].position[1],0);
    assert.equal(result[1].position[1],0);
    return result;
  }
  assert.deepEqual(simulate(30),simulate(144));
});

test("real target hits have distinct particles, and 0 demonstrates both behaviors", () => {
  const effects = createBattleEffects(() => 0.5);
  const state = createGameState();
  const point = [0,5,-12];
  effects.onGameEvent({kind:"ground",point,flightTime:1});
  const ground = particles(effects.system,"sparks");
  assert.equal(ground.length,36);
  assert.equal(particles(effects.system,"swarm").length,0);
  effects.system.clear();
  effects.onGameEvent({kind:"hit",index:0,hits:1,total:3,point,flightTime:1});
  const hit = particles(effects.system,"sparks");
  assert.equal(hit.length,39);
  assert.notDeepEqual(hit.map(p=>p.color),ground.map(p=>p.color));
  assert.equal(particles(effects.system,"swarm").length,0);
  effects.system.clear();
  effects.onGameEvent({kind:"hit",index:2,hits:3,total:3,point,flightTime:1});
  assert.equal(particles(effects.system,"swarm").length,39);
  effects.system.clear();
  const before = structuredClone(state);
  effects.demo("swarm",state);
  const demo = particles(effects.system,"swarm");
  assert.equal(demo.length,42);
  assert.equal(demo.filter(p=>p.color[0]===0.39).length,20);
  assert.equal(demo.filter(p=>p.color[2]===0.26).length,20);
  assert.deepEqual(state,before);
});


test("target burst starts at contact, expands, slows and expires at both frame rates", () => {
  const point = [0, 5, -12];
  function simulate(fps) {
    let seed = 1234;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const effects = createBattleEffects(random);
    effects.onGameEvent({kind:"hit", index:0, hits:1, total:3, point, flightTime:1});
    const motes = () => particles(effects.system, "sparks").filter(p => p.color[1] === 0.88);
    const radius = p => Math.hypot(...p.position.map((v,i) => v - point[i]));
    const initial = motes();
    assert.equal(initial.length, 12);
    assert.ok(initial.every(p => radius(p) === 0));
    assert.ok(particles(effects.system,"sparks").every(p => radius(p) === 0));
    // Use the particle clock directly to isolate the burst from ambient emissions.
    for(let i=0; i<fps/6; i++) effects.system.advance(1/fps);
    const a = motes();
    for(let i=0; i<fps/6; i++) effects.system.advance(1/fps);
    const b = motes();
    assert.ok(a.every(p => radius(p) > 0.5));
    assert.ok(b.every((p,i) => radius(p) > radius(a[i])));
    assert.ok(b.every((p,i) => radius(p)-radius(a[i]) < radius(a[i])));
    assert.ok(b.some(p=>p.position[0]>point[0]) && b.some(p=>p.position[0]<point[0]));
    effects.system.advance(1.5);
    assert.equal(particles(effects.system,"sparks").length,0);
    return b;
  }
  assert.deepEqual(simulate(30),simulate(144));
});


test("only target hits create a two-ring expanding wave and central flash", () => {
  const { interpolate } = loadTypeScript("../src/particles/easing.ts");
  const point = [0, 5, -12];
  function simulate(fps) {
    const effects = createBattleEffects(() => 0.5);
    const snapshot = () => {
      const out = [];
      effects.system.forEach(p => {
        if (!p.preset.sprite) return;
        const t = p.age / p.lifetime;
        out.push({ sprite: p.preset.sprite, position: Array.from(p.position),
          diameter: p.initialSize * interpolate(1, p.preset.endScale, t, p.preset.sizeEasing),
          alpha: interpolate(p.preset.color[3], 0, t, p.preset.opacityEasing) });
      });
      return out;
    };
    for (const kind of ["ground", "obstacle"]) {
      effects.onGameEvent({kind, point, flightTime:1});
      assert.equal(snapshot().length, 0);
      effects.system.clear();
    }
    effects.onGameEvent({kind:"hit", index:0, hits:1, total:3, point, flightTime:1});
    const initial = snapshot();
    assert.deepEqual(initial.map(p=>p.sprite), ["ring", "ring", "trail"]);
    for(let i=0; i<fps/3; i++) effects.system.advance(1/fps);
    const expanded = snapshot();
    assert.equal(expanded.length, 2, "the flash has already faded");
    assert.ok(expanded[0].diameter > 4.5 && expanded[1].diameter > 3);
    assert.ok(expanded.every((p,i) => p.alpha < initial[i].alpha && p.alpha > 0.5));
    assert.ok(expanded.every(p => p.position.every((v,i)=>v===point[i])));
    effects.system.advance(1);
    assert.equal(snapshot().length, 0);
    return expanded;
  }
  assert.deepEqual(simulate(30),simulate(144));
});
