const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const assert = require("node:assert/strict");
const { createGameState, updateGameState } = loadTypeScript(
  "../src/game/state.ts",
);
const { noInput } = require("./test-support/input.cjs");
const { generateBattlefield } = loadTypeScript("../src/game/procedural.ts");
const { getTargetPosition, targetMotionEnvelope } = loadTypeScript(
  "../src/game/targets.ts",
);

// Verify the formation and clearance over a broad range of procedural seeds.
for (const difficulty of ["normal", "hard", "extreme"]) {
  for (let seed = 1; seed <= 100; seed++) {
    const layout = generateBattlefield(difficulty, seed);
    assert.equal(layout.parkedTanks.length, 6);
    assert.equal(
      layout.obstacles.length,
      { normal: 6, hard: 10, extreme: 12 }[difficulty],
    );
    assert.deepEqual(layout, generateBattlefield(difficulty, seed));
    for (let i = 0; i < 3; i++) {
      const left = layout.parkedTanks[i],
        right = layout.parkedTanks[i + 3];
      assert.ok(left.x < right.x && left.z === right.z && left.z < -50);
      assert.ok(Math.sin(left.bodyYaw) < 0 && Math.sin(right.bodyYaw) > 0);
    }
    for (const tank of layout.parkedTanks) {
      for (const obstacle of layout.obstacles) {
        assert.ok(
          Math.abs(tank.x - obstacle.x) >= 3 + obstacle.width / 2 ||
            Math.abs(tank.z - obstacle.z) >= 3 + obstacle.depth / 2,
        );
      }
    }
  }
}
console.log(
  "OK: 300 seeded layouts have inward-facing factions and obstacle clearance.",
);

const hardState = createGameState("hard", 2001);
const initialHardSeed = hardState.layout.seed;
updateGameState(hardState, { ...noInput(), reset: true }, 0);
assert.equal(hardState.difficulty, "hard");
assert.notEqual(hardState.layout.seed, initialHardSeed);
let totalStationary = 0;
let extremeDistance = 0,
  hardDistance = 0;
for (let seed = 1; seed <= 100; seed++) {
  const layout = generateBattlefield("extreme", seed);
  for (let index = 0; index < 3; index++) {
    const base = layout.targets[index].position;
    const [maxX, maxZ] = targetMotionEnvelope("extreme");
    const at = (t) =>
      getTargetPosition(index, "extreme", t, layout.targets, seed);
    assert.notEqual(at(1)[2], base[2]);
    let stationary = 0,
      run = 0,
      longest = 0;
    let minSpeed = Infinity,
      maxSpeed = 0;
    for (let k = 1; k <= 1000; k++) {
      const t = k * 0.02;
      const prev = at(t - 0.02),
        pos = at(t);
      const distance = Math.hypot(...pos.map((v, i) => v - prev[i]));
      const speed = distance / 0.02;
      // The faster clock raises the maximum continuous speed, not the spatial envelope.
      assert.ok(distance < 0.4, "no position jumps");
      extremeDistance += distance;
      const hardNow = getTargetPosition(index, "hard", t, layout.targets, seed);
      const hardPrev = getTargetPosition(
        index,
        "hard",
        t - 0.02,
        layout.targets,
        seed,
      );
      hardDistance += Math.hypot(...hardNow.map((v, i) => v - hardPrev[i]));
      if (distance < 1e-9) {
        stationary++;
        run++;
        longest = Math.max(longest, run);
      } else {
        run = 0;
        minSpeed = Math.min(minSpeed, speed);
        maxSpeed = Math.max(maxSpeed, speed);
      }
    }
    assert.ok(longest <= 5, "holds at most 0.10 seconds");
    assert.ok(stationary <= 70, "stationary samples at most 7% of time");
    assert.ok(maxSpeed > 2 * minSpeed, "variable speed");
    totalStationary += stationary;
    for (let t = 0; t < 20; t += 0.1) {
      const pos = at(t);
      assert.ok(Math.abs(pos[0] - base[0]) <= maxX + 1e-8);
      assert.ok(Math.abs(pos[2] - base[2]) <= maxZ + 1e-8);
      assert.equal(pos[1], base[1]);
      if (index < 2) {
        const next = getTargetPosition(
          index + 1,
          "extreme",
          t,
          layout.targets,
          seed,
        );
        assert.ok(
          Math.hypot(...pos.map((v, i) => v - next[i])) >
            2 * layout.targets[index].radius,
        );
      }
    }
  }
}
assert.ok(
  extremeDistance > 1.35 * hardDistance,
  "extreme is substantially faster than hard on average",
);
assert.ok(
  totalStationary > 0 && totalStationary < 9000,
  "rare brief pauses across seeded layouts",
);
console.log(
  "OK: hard retains lateral motion; extreme uses continuous seeded XZ waypoints and pauses.",
);
