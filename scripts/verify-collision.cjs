const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const assert = require("node:assert/strict");
const { createGameState } = loadTypeScript("../src/game/state.ts");
const { noInput } = require("./test-support/input.cjs");
const {
  intersectAabb,
  tankBounds,
  getObstacleBounds,
  blocked,
  barrelSegment,
  segmentIntersectsAabb,
  getSolidBounds,
  blockedAgainst,
} = loadTypeScript("../src/game/collision.ts");
const { moveTank } = loadTypeScript("../src/game/movement.ts");
const { projectileBoxContact, firstImpact } = loadTypeScript(
  "../src/game/physics.ts",
);
const { generateBattlefield } = loadTypeScript("../src/game/procedural.ts");
const { targetMotionEnvelope } = loadTypeScript("../src/game/targets.ts");

const selection = createGameState();
const unit = { min: [0, 0, 0], max: [1, 1, 1] };
assert.equal(intersectAabb(unit, { min: [1, 0, 0], max: [2, 1, 1] })[0], false);
const [overlaps, correction] = intersectAabb(unit, {
  min: [0.75, 0, 0],
  max: [2, 1, 1],
});
assert.equal(overlaps, true);
assert.deepEqual(correction, [-0.25, 0, 0]);
const obstacle = { x: 0, z: -8, width: 3, depth: 3, height: 3, kind: "crate" };
const obstacleBounds = getObstacleBounds([obstacle]);
const approach = createGameState();
approach.elevation = 5;
approach.z = -2;
assert.equal(blocked(approach, [obstacle]), false);
const stopped = moveTank(
  approach,
  { ...noInput(), drive: 1 },
  1,
  approach.cameraMode,
  [obstacle],
);
assert.equal(intersectAabb(tankBounds(stopped), obstacleBounds[0])[0], false);
assert.equal(blocked(stopped, [obstacle]), false);
assert.ok(stopped.z < approach.z && stopped.z > -4);
const [gunStart, gunEnd] = barrelSegment(stopped);
assert.equal(
  segmentIntersectsAabb(gunStart, gunEnd, obstacleBounds[0], 0.3),
  false,
);
// A side wall blocks turret yaw even while the chassis stands still.
const side = { x: -2.7, z: 0, width: 0.5, depth: 3, height: 3, kind: "wall" };
const swivel = createGameState();
swivel.elevation = 5;
const rotated = moveTank(swivel, { ...noInput(), turretTurn: 1 }, 1, "barrel", [
  side,
]);
assert.ok(rotated.turretYaw > 0 && rotated.turretYaw < Math.PI / 2);
assert.equal(blocked(rotated, [side]), false);
const retreat = moveTank(stopped, { ...noInput(), drive: -1 }, 0.5, "barrel", [
  obstacle,
]);
assert.ok(retreat.z > stopped.z);
const parked = selection.layout.parkedTanks[0];
assert.equal(
  blockedAgainst({ ...parked, y: 0 }, getSolidBounds(selection.layout)),
  true,
);
console.log(
  "OK: cannon, sight and turret rotations respect solid obstacles and parked tanks.",
);

const box = { min: [-1, 0, -6], max: [1, 3, -5] };
const shotThrough = { origin: [0, 2, 0], velocity: [0, 0, -22], elapsed: 0 };
const hitTime = projectileBoxContact(shotThrough, box, 0, 0.5);
assert.ok(Math.abs(hitTime - (5 - 0.18) / 22) < 1e-8);
const behind = [{ position: [0, 1.5, -8], radius: 1.3 }];
assert.equal(
  firstImpact(shotThrough, 0, 0.5, behind, [false], undefined, [box]).kind,
  "obstacle",
);
const before = [{ position: [0, 1.9, -2.5], radius: 0.6 }];
assert.equal(
  firstImpact(shotThrough, 0, 0.5, before, [false], undefined, [box]).kind,
  "target",
);
assert.equal(
  projectileBoxContact({ ...shotThrough, origin: [0, 7, 0] }, box, 0, 0.5),
  null,
);

// The aerial barriers are real elevated AABBs, not ground-height colliders.
for (const difficulty of ["hard", "extreme"]) {
  for (let seed = 1; seed <= 100; seed++) {
    const layout = generateBattlefield(difficulty, seed);
    const [mx, mz] = targetMotionEnvelope(difficulty);
    const air = layout.obstacles.filter((o) => o.kind === "air");
    assert.equal(air.length, difficulty === "extreme" ? 4 : 2);
    const bounds = getObstacleBounds(layout.obstacles);
    for (let i = 0; i < layout.obstacles.length; i++) {
      const o = layout.obstacles[i];
      assert.equal(bounds[i].min[1], o.baseY ?? 0);
      assert.equal(bounds[i].max[1], (o.baseY ?? 0) + o.height);
      assert.ok(
        layout.targets.every(
          (t) =>
            Math.abs(o.x - t.position[0]) >=
              mx + t.radius + o.width / 2 + 0.6 ||
            Math.abs(o.z - t.position[2]) >= mz + t.radius + o.depth / 2 + 0.6,
        ),
      );
      if (o.kind === "air") assert.ok(o.baseY > 3);
    }
  }
}
const airborne = {
  x: 0,
  z: -5.5,
  width: 4,
  depth: 1,
  height: 1,
  baseY: 4,
  kind: "air",
};
const elevated = getObstacleBounds([airborne])[0];
assert.equal(
  projectileBoxContact(
    { origin: [0, 4.5, 0], velocity: [0, 0, -22], elapsed: 0 },
    elevated,
    0,
    0.5,
  ) !== null,
  true,
);
assert.equal(
  projectileBoxContact(
    { origin: [0, 2, 0], velocity: [0, 0, -22], elapsed: 0 },
    elevated,
    0,
    0.5,
  ),
  null,
);
const under = { ...createGameState(), x: 0, z: -5.5, elevation: 5 };
assert.equal(blockedAgainst(under, [elevated]), false);
console.log(
  "OK: weighted layouts preserve swept target clearance; elevated solids stop shots but allow passage below.",
);
