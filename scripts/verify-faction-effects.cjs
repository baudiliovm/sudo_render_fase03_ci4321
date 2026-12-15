const assert = require("node:assert/strict");
const test = require("node:test");
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const { createGameState } = loadTypeScript("../src/game/state.ts");
const { createBattleEffects } = loadTypeScript("../src/particles/effects.ts");
const { createAmbientShots, forEachAmbientShot } = loadTypeScript("../src/scene/ambient.ts");
const { COMMANDERS } = loadTypeScript("../src/config/scene.ts");

function snapshot(system, family) {
  const items = [];
  system.forEach(p => {
    if (p.preset.family === family) items.push({ position: Array.from(p.position), color: Array.from(p.preset.color), age: p.age, size: p.initialSize });
  });
  return items;
}

test("faction tracers share the rendered shot position and alternate palettes", () => {
  const { layout } = createGameState();
  const seen = new Set();
  for (let i = 0; i < 14 * 30; i++) {
    const time = i / 30;
    const shots = [];
    forEachAmbientShot(layout, time, (faction, point, muzzle, progress) => {
      seen.add(faction);
      assert.ok(progress >= 0 && progress < 1);
      assert.ok(Math.abs(muzzle[0]) < 25);
      shots.push(point);
      if (progress < 0.08) shots.push(muzzle);
    });
    const rendered = createAmbientShots(layout, time);
    assert.equal(rendered.length, shots.length);
    rendered.forEach((item, index) => {
      assert.ok(shots[index].every((v, axis) => Math.abs(v - item.model[12 + axis]) < 1e-5));
    });
  }
  assert.deepEqual([...seen].sort(), ["magitek", "void"]);
});

test("nearby faction trails are bounded, frame independent and decorative", () => {
  function simulate(fps) {
    const state = createGameState();
    state.z = -68;
    const before = structuredClone(state);
    const effects = createBattleEffects(() => 0.5);
    const colors = new Set();
    for (let i = 0; i < 14 * fps; i++) {
      effects.update(1 / fps, state);
      const trails = snapshot(effects.system, "trail");
      assert.ok(trails.length <= 16);
      trails.forEach(p => colors.add(p.color.join(",")));
    }
    assert.equal(colors.size, 4);
    assert.deepEqual(state, before);
    return snapshot(effects.system, "trail");
  }
  assert.deepEqual(simulate(30), simulate(144));
});

test("commander auras activate nearby, dissipate away and reset with the game", () => {
  const state = createGameState();
  const effects = createBattleEffects(() => 0.5);
  effects.update(2, state);
  assert.equal(snapshot(effects.system, "swarm").length, 0);
  for (const side of [-1, 1]) {
    state.x = COMMANDERS.x * side;
    state.z = COMMANDERS.z;
    effects.update(2.4, state);
    const motes = snapshot(effects.system, "swarm");
    assert.ok(motes.length >= 9 && motes.length <= 15);
    assert.ok(motes.every(p => p.size >= 0.28 && p.size <= 0.50 && p.color[3] >= 0.90));
    assert.ok(motes.every(p => Math.hypot(p.position[0]-state.x,p.position[2]-state.z)<2));
    assert.ok(motes.some(p => p.color[0] === (side < 0 ? 0.94 : 0.25)));
    state.x = state.z = 0;
    effects.update(2.2, state);
    assert.equal(snapshot(effects.system, "swarm").length, 0);
  }
  effects.onGameEvent({kind:"reset",seed:state.layout.seed});
  assert.equal(snapshot(effects.system, "trail").length, 0);
  assert.equal(snapshot(effects.system, "swarm").length, 0);
});
