const assert = require("node:assert/strict");
const test = require("node:test");
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const { createBattleEffects } = loadTypeScript("../src/particles/effects.ts");
const { createGameState } = loadTypeScript("../src/game/state.ts");
function leaves(system) {
  const result = [];
  system.forEach(p => { if (p.preset.family === "weather") result.push({position: Array.from(p.position), angle: p.angle, age: p.age}); });
  return result;
}
test("weather is bounded, animated and deterministic at 30/144 FPS", () => {
  function run(fps) {
    let seed = 123;
    const effects = createBattleEffects(() => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const state = createGameState();
    const before = structuredClone(state);
    for (let i = 0; i < fps * 8; i++) {
      effects.update(1 / fps, state);
      assert.ok(leaves(effects.system).length <= 32);
    }
    const result = leaves(effects.system);
    assert.ok(result.length >= 8);
    assert.ok(result.every(p => p.position.every(Number.isFinite) && p.position[1] > 0));
    assert.deepEqual(state, before);
    effects.demo("weather", state);
    effects.update(5, state);
    assert.equal(leaves(effects.system).length, 0);
    effects.demo("weather", state);
    effects.update(2, state);
    assert.ok(leaves(effects.system).length > 0);
    effects.onGameEvent({kind:"reset",seed:state.layout.seed});
    assert.equal(leaves(effects.system).length, 0);
    return result;
  }
  assert.deepEqual(run(30), run(144));
});
