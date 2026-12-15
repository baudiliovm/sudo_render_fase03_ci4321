const assert = require("node:assert/strict");
const test = require("node:test");
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const { createBattleEffects } = loadTypeScript("../src/particles/effects.ts");
const { createGameState } = loadTypeScript("../src/game/state.ts");
const { createWeather, chooseWeather, weatherCellBounds } = loadTypeScript("../src/particles/weather.ts");
const { createParticleSystem } = loadTypeScript("../src/particles/system.ts");
const rng = () => { let s = 123; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
function particles(system) {
  const result = [];
  system.forEach(p => { if (p.preset.family === "weather") result.push({sprite: p.preset.sprite ?? "leaf", position: Array.from(p.position), angle: p.angle, age: p.age}); });
  return result;
}
test("world weather is bounded and deterministic at 30/144 FPS", () => {
  function run(fps) {
    const effects = createBattleEffects(rng(), 0);
    const state = createGameState();
    const before = structuredClone(state);
    for (let i = 0; i < fps * 8; i++) {
      effects.update(1 / fps, state);
      assert.ok(particles(effects.system).length <= 128);
    }
    const result = particles(effects.system);
    assert.ok(result.length >= 20);
    assert.ok(result.every(p => p.sprite === "leaf" && p.position.every(Number.isFinite) && p.position[1] > 0));
    assert.deepEqual(state, before);
    effects.demo("weather", state);
    assert.equal(effects.weatherVisual().to, "sunset");
    effects.update(1.2, state);
    assert.ok(Math.abs(effects.weatherVisual().mix - 0.5) < 1e-8);
    effects.demo("weather", state);
    effects.update(7, state);
    assert.equal(effects.weatherVisual().to, "rain");
    assert.ok(particles(effects.system).length >= 45);
    assert.ok(particles(effects.system).every(p => p.sprite === "rain" && p.position[1] > 0));
    effects.demo("weather", state);
    effects.update(2, state);
    assert.equal(effects.weatherVisual().to, "clear");
    assert.ok(particles(effects.system).every(p => p.sprite === "leaf"));
    effects.onGameEvent({kind:"reset",seed:state.layout.seed});
    assert.equal(particles(effects.system).length, 0);
    return result;
  }
  assert.deepEqual(run(30), run(144));
});
test("weather emitters are anchored in world cells, not camera orientation or precise player pose", () => {
  const state = createGameState();
  function run(pose) {
    const random = rng(), system = createParticleSystem(random), weather = createWeather(system, random, 0);
    system.advance(6, step => weather.step({...state, ...pose}, step));
    return particles(system);
  }
  assert.deepEqual(run({}), run({x: 2, z: -1, bodyYaw: 2, turretYaw: 1, cameraMode: "barrel"}));
  assert.notDeepEqual(weatherCellBounds(0, 0), weatherCellBounds(30, -50));
  for (const [x,z] of [[-40,-95],[40,25],[0,0]]) {
    const b = weatherCellBounds(x,z);
    assert.ok(b.minX >= -40 && b.maxX <= 40 && b.minZ >= -95 && b.maxZ <= 25);
  }
});
test("weighted automatic selection and smooth lighting run without input", () => {
  assert.deepEqual([0, .399, .4, .799, .8, .999].map(chooseWeather), ["clear", "clear", "sunset", "sunset", "rain", "rain"]);
  const state = createGameState(), random = rng(), system = createParticleSystem(random), weather = createWeather(system, random, 0);
  const first = weather.visual().to;
  const seen = new Set([first]);
  for (let i = 0; i < 300; i++) {
    system.advance(1, step => weather.step(state, step));
    const visual = weather.visual();
    seen.add(visual.to);
    assert.ok([...visual.ambient, ...visual.diffuse, visual.mix].every(x => x >= 0 && x <= 1));
  }
  assert.ok(seen.size >= 2);
});
