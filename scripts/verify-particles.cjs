const assert = require("node:assert/strict");
const test = require("node:test");
const { mat4, vec3 } = require("gl-matrix");
const { noInput } = require("./test-support/input.cjs");
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const { createGameState, updateGameState } = loadTypeScript("../src/game/state.ts");
const { projectilePosition } = loadTypeScript("../src/game/physics.ts");
const { createBattleEffects } = loadTypeScript("../src/particles/effects.ts");
const { createParticleSystem } = loadTypeScript("../src/particles/system.ts");
const { createBillboardTransform } = loadTypeScript("../src/particles/render.ts");
const { getCamera } = loadTypeScript("../src/scene/camera.ts");

function snapshot(system, family) {
  const particles = [];
  system.forEach((particle) => {
    if (family === undefined || particle.preset.family === family) {
      particles.push({ age: particle.age, position: Array.from(particle.position) });
    }
  });
  return particles;
}

test("the fixed step and continuous emission agree at 30 and 144 FPS", () => {
  function simulate(fps) {
    const state = createGameState();
    const effects = createBattleEffects(() => 0.43);
    effects.demo("smoke", state);
    effects.demo("swarm", state);
    for (let frame = 0; frame < fps; frame++) effects.update(1 / fps, state);
    return snapshot(effects.system);
  }
  const slow = simulate(30);
  assert.ok(slow.length > 39);
  assert.deepEqual(slow, simulate(144));
});

test("family capacity is bounded without starving other effects and expired slots are reused", () => {
  const system = createParticleSystem(() => 0.5);
  const preset = {
    family: "sparks",
    lifetime: [0.25, 0.25],
    size: [1, 1],
    endScale: 1,
    aspect: 1,
    color: [1, 1, 1, 1],
    acceleration: [0, 0, 0],
    spin: [0, 0],
  };
  const spawn = { position: [0, 0, 0], velocity: [0, 0, 0] };
  for (let i = 0; i < 110; i++) system.emit(preset, spawn);
  system.emit({ ...preset, family: "smoke" }, spawn);
  assert.equal(snapshot(system, "sparks").length, 96);
  assert.equal(snapshot(system, "smoke").length, 1);
  assert.equal(system.advance(0.3), true, "draw once to clear expired particles");
  assert.equal(snapshot(system).length, 0);
  assert.equal(system.advance(0.1), false);
  system.emit(preset, spawn);
  assert.equal(snapshot(system, "sparks").length, 1);
});

test("the trace follows the ballistic path and stops at the resolved contact", () => {
  for (const fps of [30, 144]) {
    const state = createGameState();
    const effects = createBattleEffects(() => 0.5);
    const target = state.layout.targets[0];
    state.x = target.position[0];
    state.elevation = 35;
    let projectile;
    let contact;
    const onEvent = (event) => {
      effects.onGameEvent(event);
      if (event.kind === "fire") projectile = event.projectile;
      if (event.kind === "hit") contact = event;
    };
    for (let frame = 0; !contact && frame < 3 * fps; frame++) {
      effects.update(1 / fps, state);
      updateGameState(state, { ...noInput(), fire: frame === 0 }, 1 / fps, onEvent);
      effects.syncProjectile();
    }
    assert.equal(contact?.index, 0);
    assert.deepEqual(contact.point, projectilePosition(projectile, contact.flightTime));
    const trail = snapshot(effects.system, "trail");
    assert.ok(trail.length > 5);
    for (const { position } of trail) {
      const time = (position[2] - projectile.origin[2]) / projectile.velocity[2];
      assert.ok(time <= contact.flightTime + 1e-6);
      assert.ok(vec3.distance(position, projectilePosition(projectile, time)) < 1e-5);
    }
    const lastTime = Math.max(...trail.map(({ position }) =>
      (position[2] - projectile.origin[2]) / projectile.velocity[2],
    ));
    assert.ok(contact.flightTime - lastTime <= 1 / 72 + 1e-6);
    let targetSparks = 0;
    effects.system.forEach(particle => {
      if (particle.preset.family === "sparks" && !particle.preset.sprite && particle.preset.color[3] === 1) targetSparks++;
    });
    assert.equal(targetSparks, 36);
    effects.update(1, state);
    effects.syncProjectile();
    assert.equal(snapshot(effects.system, "trail").length, 0);
  }
});

test("demos leave gameplay intact and both layout reset events clear the effects", () => {
  const state = createGameState();
  const effects = createBattleEffects(() => 0.5);
  for (const input of [{ reset: true }, { difficulty: "hard" }]) {
    const before = structuredClone(state);
    for (const family of ["sparks", "smoke", "trail", "swarm"]) {
      assert.equal(effects.demo(family, state), true);
      assert.ok(snapshot(effects.system, family).length > 0);
    }
    assert.deepEqual(state, before);
    updateGameState(state, { ...noInput(), ...input }, 0, effects.onGameEvent);
    assert.equal(snapshot(effects.system).length, 0);
    effects.update(0.2, state);
    const ambient = snapshot(effects.system);
    assert.equal(ambient.length, 0, "no smoke before the first ambient impact");
    effects.update(0.85, state);
    assert.ok(snapshot(effects.system, "smoke").length > 0, "smoke starts at the first ambient impact");
  }
});

test("particle quads face the eye in perspective and the view axis from above", () => {
  const state = createGameState();
  const model = mat4.create();
  const orient = createBillboardTransform();
  for (const mode of ["chase", "barrel", "top"]) {
    const camera = getCamera(state, 16 / 9, mode);
    const up = [camera.view[1], camera.view[5], camera.view[9]];
    const viewNormal = [camera.view[2], camera.view[6], camera.view[10]];
    const positions = [[7, 2, -10], camera.eye, vec3.add(vec3.create(), camera.eye, up)];
    for (const position of positions) {
      orient(model, position, camera, 2, 3, 0.7);
      const toEye = vec3.subtract(vec3.create(), camera.eye, position);
      const expected = mode === "top" || vec3.length(toEye) < 1e-5
        ? viewNormal
        : vec3.normalize(toEye, toEye);
      const normal = model.slice(8, 11);
      const right = model.slice(0, 3);
      const spriteUp = model.slice(4, 7);
      assert.ok(vec3.distance(normal, expected) < 1e-5);
      assert.ok(Math.abs(vec3.length(right) - 2) < 1e-5);
      assert.ok(Math.abs(vec3.length(spriteUp) - 3) < 1e-5);
      assert.ok(vec3.dot(vec3.cross(vec3.create(), right, spriteUp), normal) > 0);
    }
  }
});
