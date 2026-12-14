const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const assert = require("node:assert/strict");
const { createGameState, updateGameState } = loadTypeScript(
  "../src/game/state.ts",
);
const { noInput } = require("./test-support/input.cjs");
const { generateBattlefield } = loadTypeScript("../src/game/procedural.ts");
const { getTargetPosition } = loadTypeScript("../src/game/targets.ts");
const { getCamera } = loadTypeScript("../src/scene/camera.ts");
const { GROUND, TANK_COLORS } = loadTypeScript("../src/config/scene.ts");
const { moveTank } = loadTypeScript("../src/game/movement.ts");

for (const difficulty of ["hard", "extreme"]) {
  const layout = generateBattlefield(
    difficulty,
    difficulty === "hard" ? 2001 : 2002,
  );
  const x0 = getTargetPosition(0, difficulty, 0, layout.targets)[0];
  const x1 = getTargetPosition(0, difficulty, 0.5, layout.targets)[0];
  assert.notEqual(x0, x1, `${difficulty} should move the targets`);
}

const wonState = createGameState();
const events = [];
for (const index of [0, 1, 2]) {
  wonState.x = wonState.layout.targets[index].position[0];
  wonState.elevation = 35;
  wonState.powerLevel = index + 1;
  updateGameState(wonState, { ...noInput(), fire: true }, 0, (event) =>
    events.push(event),
  );
  for (let frame = 0; wonState.projectile && frame < 300; frame++) {
    updateGameState(wonState, noInput(), 1 / 60, (event) => events.push(event));
  }
}
assert.equal(wonState.shotsFired, 3);
assert.ok(
  wonState.hitTargets.every(Boolean),
  "Three targets should be defeated",
);
assert.equal(
  events.filter((event) => event.kind === "won").length,
  1,
  "Victory occurs once",
);

const state = createGameState();
updateGameState(state, { ...noInput(), difficulty: "extreme", fire: true }, 0);
const seedBeforeReset = state.layout.seed;
updateGameState(state, { ...noInput(), reset: true }, 0);
assert.equal(state.difficulty, "extreme");
assert.equal(state.projectile, null);
assert.equal(state.shotsFired, 0);
assert.ok(state.hitTargets.every((hit) => !hit));
assert.notEqual(state.layout.seed, seedBeforeReset);

const tank = createGameState();
updateGameState(tank, { ...noInput(), bodyTurn: 1 }, 1 / 1.3);
updateGameState(tank, { ...noInput(), drive: 1, fire: true }, 0.1);
const shot = tank.projectile;
assert.ok(shot && shot.velocity[0] < -9);
assert.ok(Math.abs(shot.velocity[2]) < 1e-5);
assert.ok(tank.x < -0.5 && Math.abs(tank.z) < 1e-5);
const { origin, velocity } = shot;
updateGameState(
  tank,
  { ...noInput(), turretTurn: -1, elevation: 1, fire: true },
  0.1,
);
assert.strictEqual(tank.projectile.origin, origin);
assert.strictEqual(tank.projectile.velocity, velocity);
assert.equal(tank.shotsFired, 1);
updateGameState(tank, { ...noInput(), reset: true }, 0);
assert.equal(tank.projectile, null);
assert.equal(tank.shotsFired, 0);
console.log(
  "OK: the cannon follows the tank and shots already in flight keep their heading.",
);

const selection = createGameState();
for (const mode of ["top", "barrel", "chase"]) {
  assert.equal(
    updateGameState(selection, { ...noInput(), cycleCamera: true }, 0),
    true,
  );
  assert.equal(selection.cameraMode, mode);
  const camera = getCamera(selection, 16 / 9, mode);
  assert.equal(camera.mode, mode);
  assert.ok([...camera.view, ...camera.projection].every(Number.isFinite));
}
selection.elevation = 90;
const vertical = getCamera(selection, 16 / 9, "barrel");
assert.ok([...vertical.view].every(Number.isFinite));
for (let i = 1; i <= TANK_COLORS.length; i++) {
  updateGameState(selection, { ...noInput(), cycleColor: true }, 0);
  assert.equal(selection.colorIndex, i % TANK_COLORS.length);
}

const falling = createGameState();
falling.x = GROUND.center[0] + GROUND.size[0] / 2 - 0.1;
falling.bodyYaw = -Math.PI / 2;
updateGameState(falling, { ...noInput(), drive: 1 }, 0.1);
assert.ok(falling.fall);
updateGameState(falling, noInput(), 0.5);
assert.ok(falling.y < 0);
assert.ok(falling.x > GROUND.center[0] + GROUND.size[0] / 2);
for (let i = 0; i < 60 && falling.fall; i++)
  updateGameState(falling, noInput(), 1 / 30);
assert.equal(falling.projectile, null);
console.log("OK: camera/color cycling and falling/reset.");

const firstPerson = createGameState();
firstPerson.cameraMode = "barrel";
firstPerson.turretYaw = Math.PI / 2;
const fpMoved = moveTank(
  firstPerson,
  { ...noInput(), drive: 1 },
  0.5,
  "barrel",
);
assert.ok(
  fpMoved.x < -2.7,
  "In first person, W should follow the turret heading",
);
assert.ok(
  Math.abs(fpMoved.z) < 0.35,
  "First-person forward movement should no longer follow the old chassis axis",
);
console.log("OK: first-person driving follows the current aiming direction.");

const ambientState = createGameState();
updateGameState(ambientState, noInput(), 1);
assert.equal(ambientState.ambientTime, 1);
assert.equal(ambientState.projectile, null);
assert.equal(ambientState.shotsFired, 0);
assert.ok(ambientState.hitTargets.every((hit) => !hit));
console.log("OK: ambient animation cannot alter player projectile or score.");
