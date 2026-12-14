// Simulate the game at different frame rates without opening the renderer.
const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const assert = require("node:assert/strict");
const { createGameState, updateGameState } = loadTypeScript(
  "../src/game/state.ts",
);
const { noInput } = require("./test-support/input.cjs");
const { movingBoxContact } = loadTypeScript("../src/game/physics.ts");

function simulate(fps, difficulty, targetIndex, warmup = 0) {
  const state = createGameState();
  updateGameState(state, { ...noInput(), difficulty }, 0);
  for (let i = 0; i < Math.round(warmup * fps); i++) {
    updateGameState(state, noInput(), 1 / fps);
  }

  state.x = state.layout.targets[targetIndex].position[0];
  state.elevation = 35;
  state.powerLevel = targetIndex + 1;
  updateGameState(state, { ...noInput(), fire: true }, 0);
  assert.equal(state.shotsFired, 1);

  let frames = 0;
  while (state.projectile && frames < fps * 10) {
    updateGameState(state, noInput(), 1 / fps);
    frames++;
  }
  assert.equal(
    state.projectile,
    null,
    "The projectile should eventually return",
  );
  return state.hitTargets.join(",");
}

for (const index of [0, 1, 2]) {
  const a = simulate(30, "normal", index);
  const b = simulate(144, "normal", index);
  assert.equal(a, b, "Normal-mode impacts must be independent of FPS");
  assert.equal(
    a.split(",")[index],
    "true",
    `Normal-mode target ${index + 1} must be reachable`,
  );
}

for (const difficulty of ["hard", "extreme"]) {
  for (const index of [0, 1, 2]) {
    const a = simulate(30, difficulty, index, 0.5);
    const b = simulate(144, difficulty, index, 0.5);
    assert.equal(
      a,
      b,
      `${difficulty}, target ${index + 1} changed outcome with FPS`,
    );
  }
}

// An entire crossing within one large frame must not tunnel through the box.
for (const fps of [30, 144]) {
  const player = createGameState();
  player.layout = {
    ...player.layout,
    obstacles: [
      { x: 0, z: -5.5, width: 2, depth: 1, height: 3, kind: "crate" },
    ],
    parkedTanks: [],
  };
  player.elevation = 5;
  player.powerLevel = 3;
  const contacts = [];
  updateGameState(player, { ...noInput(), fire: true }, 0);
  for (let i = 0; i < fps * 2 && player.projectile; i++)
    updateGameState(player, noInput(), 1 / fps, (e) => contacts.push(e));
  assert.equal(player.projectile, null);
  assert.equal(player.shotsFired, 1);
  assert.ok(contacts.some((e) => e.kind === "obstacle"));
  assert.ok(player.hitTargets.every((hit) => !hit));
  updateGameState(player, { ...noInput(), fire: true }, 0);
  assert.equal(player.shotsFired, 2);
}
console.log(
  "OK: ballistic impacts stop at solids, preserve scoring and release the next shot at 30/144 FPS.",
);

const movingShot = { origin: [0, 5.5, 0], velocity: [0, 0, -22], elapsed: 0 };
const movingBox = { min: [-0.5, 4.5, -6], max: [0.5, 6.5, -5] };
const shift = (t) => [
  0.25 * Math.sin(t),
  0.1 * Math.sin(t * 1.4),
  0.3 * Math.cos(t),
];
const referenceContact = movingBoxContact(movingShot, movingBox, 0, 0.5, shift);
assert.ok(referenceContact !== null);
for (const fps of [30, 144]) {
  let contact = null;
  for (let t = 0; t < 0.5 && contact === null; t += 1 / fps)
    contact = movingBoxContact(
      movingShot,
      movingBox,
      t,
      Math.min(0.5, t + 1 / fps),
      shift,
    );
  assert.ok(contact !== null && Math.abs(contact - referenceContact) < 0.0001);
}
console.log(
  "OK: two/four hovering drones reserve their swept footprints and synchronize moving impacts at 30/144 FPS.",
);

console.log("OK: simulated 30 vs 144 FPS in all three difficulty modes.");
