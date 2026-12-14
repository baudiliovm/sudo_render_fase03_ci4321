const { loadTypeScript } = require("./test-support/load-typescript.cjs");
const assert = require("node:assert/strict");
const { createGameState } = loadTypeScript("../src/game/state.ts");
const { getObstacleBounds, getSolidBounds, blockedAgainst } = loadTypeScript(
  "../src/game/collision.ts",
);
const { generateBattlefield } = loadTypeScript("../src/game/procedural.ts");
const { targetMotionEnvelope } = loadTypeScript("../src/game/targets.ts");
const { createObstacles } = loadTypeScript("../src/scene/obstacles.ts");
const { createBox, createCylinder } = loadTypeScript(
  "../src/rendering/geometry.ts",
);
const { droneOffset, DRONE_SWAY, DRONE_MIN_BASE } = loadTypeScript(
  "../src/game/drone-motion.ts",
);
const { TANK_COLORS } = loadTypeScript("../src/config/scene.ts");

const droneMeshes = { box: createBox(), cylinder: createCylinder() };
const dummyTexture = {};
for (const difficulty of ["hard", "extreme"])
  for (let seed = 1; seed <= 100; seed++) {
    const drones = generateBattlefield(difficulty, seed).obstacles.filter(
      (o) => o.kind === "air",
    );
    assert.equal(drones.length, difficulty === "hard" ? 2 : 4);
    for (const drone of drones) {
      const bounds = getObstacleBounds([drone])[0];
      const parts = createObstacles(
        dummyTexture,
        dummyTexture,
        [drone],
        dummyTexture,
      );
      assert.equal(parts.filter((p) => p.mesh === "cylinder").length, 4);
      assert.equal(parts.filter((p) => p.unlit).length, 1);
      for (const part of parts) {
        const { vertices } = droneMeshes[part.mesh];
        const m = part.model;
        for (let i = 0; i < vertices.length; i += 8) {
          for (let axis = 0; axis < 3; axis++) {
            const v =
              m[axis] * vertices[i] +
              m[4 + axis] * vertices[i + 1] +
              m[8 + axis] * vertices[i + 2] +
              m[12 + axis];
            assert.ok(
              v >= bounds.min[axis] - 1e-5 && v <= bounds.max[axis] + 1e-5,
              "Drone mesh exceeds its collision volume",
            );
          }
        }
      }
    }
  }
console.log(
  "OK: 600 drones have four rotors and every mesh vertex fits the elevated AABB.",
);

for (const difficulty of ["hard", "extreme"])
  for (let seed = 1; seed <= 100; seed++) {
    const layout = generateBattlefield(difficulty, seed);
    const [mx, mz] = targetMotionEnvelope(difficulty);
    for (let index = 0; index < layout.obstacles.length; index++) {
      const o = layout.obstacles[index];
      if (o.kind !== "air") continue;
      assert.ok(o.baseY >= DRONE_MIN_BASE);
      assert.ok(
        layout.targets.every(
          (t) =>
            Math.abs(o.x - t.position[0]) >=
              mx + t.radius + o.width / 2 + 0.6 + DRONE_SWAY.x ||
            Math.abs(o.z - t.position[2]) >=
              mz + t.radius + o.depth / 2 + 0.6 + DRONE_SWAY.z,
        ),
      );
      const base = getSolidBounds(layout)[index];
      for (const t of [0, 0.5, 1, 3, 6]) {
        const offset = droneOffset(index, seed, t);
        const live = getSolidBounds(layout, t)[index];
        for (let a = 0; a < 3; a++)
          assert.ok(Math.abs(live.min[a] - base.min[a] - offset[a]) < 1e-8);
        assert.equal(
          blockedAgainst(
            { ...createGameState(), x: o.x, z: o.z, elevation: 90 },
            [live],
          ),
          false,
        );
      }
    }
  }

// Both commanders and their standards have reserved sites in every layout.
const { COMMANDERS } = loadTypeScript("../src/config/scene.ts");
const { createCommanders } = loadTypeScript("../src/scene/commanders.ts");
const { createSphere, createHorn } = loadTypeScript(
  "../src/rendering/geometry.ts",
);
const commanderMeshes = {
  ...droneMeshes,
  sphere: createSphere(),
  horn: createHorn(),
};
const commanders = createCommanders();
for (const side of [-1, 1]) {
  const parts = commanders.filter((p) => side * p.model[12] > 0);
  assert.ok(parts.length > 15);
  for (const part of parts) {
    const { vertices } = commanderMeshes[part.mesh];
    const m = part.model;
    for (let i = 0; i < vertices.length; i += 8) {
      const x =
        m[0] * vertices[i] +
        m[4] * vertices[i + 1] +
        m[8] * vertices[i + 2] +
        m[12];
      const y =
        m[1] * vertices[i] +
        m[5] * vertices[i + 1] +
        m[9] * vertices[i + 2] +
        m[13];
      const z =
        m[2] * vertices[i] +
        m[6] * vertices[i + 1] +
        m[10] * vertices[i + 2] +
        m[14];
      assert.ok(
        Math.abs(x - side * COMMANDERS.x) < COMMANDERS.clearance &&
          Math.abs(z - COMMANDERS.z) < COMMANDERS.clearance &&
          y >= -1e-5,
      );
    }
  }
}
for (const difficulty of ["normal", "hard", "extreme"]) {
  for (let seed = 1; seed <= 100; seed++) {
    const layout = generateBattlefield(difficulty, seed);
    for (const o of layout.obstacles) {
      const sx = o.kind === "air" ? DRONE_SWAY.x : 0,
        sz = o.kind === "air" ? DRONE_SWAY.z : 0;
      assert.ok(
        Math.abs(Math.abs(o.x) - COMMANDERS.x) >=
          COMMANDERS.clearance + o.width / 2 + sx ||
          Math.abs(o.z - COMMANDERS.z) >=
            COMMANDERS.clearance + o.depth / 2 + sz,
      );
    }
    for (const b of layout.bushes) {
      assert.ok(
        Math.abs(Math.abs(b.x) - COMMANDERS.x) >=
          COMMANDERS.clearance + b.width / 2 ||
          Math.abs(b.z - COMMANDERS.z) >= COMMANDERS.clearance + b.width / 2,
      );
    }
  }
}
console.log(
  "OK: both commanders and standards fit their reserved sites in 300 layouts.",
);

// Both skins stay inside the existing solid volumes and use the same muzzle.
const { createTank, getTankTransforms } = loadTypeScript(
  "../src/scene/turret.ts",
);
const skinsLayout = generateBattlefield("normal", 1001);
const skinBounds = getSolidBounds(skinsLayout);
for (let index = 0; index < skinsLayout.parkedTanks.length; index++) {
  const pose = { ...skinsLayout.parkedTanks[index], y: 0 };
  const faction = pose.x < 0 ? "void" : "magitek";
  const parts = createTank(pose, 1, pose.colorIndex, dummyTexture, {
    showPowerBars: false,
    faction,
  });
  const original = createTank(pose, 1, pose.colorIndex, dummyTexture, {
    showPowerBars: false,
  });
  assert.ok(parts.length > original.length);
  assert.ok(parts.length <= original.length + 6);
  assert.notDeepEqual(parts, original);
  assert.equal(
    parts.filter((o) => o.mesh === "horn").length,
    faction === "void" ? 2 : 0,
  );
  const muzzle = getTankTransforms(pose).muzzle;
  assert.deepEqual(
    parts.filter((o) => o.mesh === "cylinder").map((o) => o.model),
    original.filter((o) => o.mesh === "cylinder").map((o) => o.model),
  );
  assert.ok(muzzle[12] * Math.sign(pose.x) < Math.abs(pose.x));
  const bounds = skinBounds.slice(
    skinsLayout.obstacles.length + 3 * index,
    skinsLayout.obstacles.length + 3 * index + 3,
  );
  // Only the modified visual pieces must fit the existing body or turret box;
  // the unchanged gun uses its pre-existing conservative collider.
  for (const part of parts.filter((o) => o.mesh !== "cylinder")) {
    const { vertices } = commanderMeshes[part.mesh];
    const m = part.model;
    for (let i = 0; i < vertices.length; i += 8) {
      const point = [0, 1, 2].map(
        (a) =>
          m[a] * vertices[i] +
          m[4 + a] * vertices[i + 1] +
          m[8 + a] * vertices[i + 2] +
          m[12 + a],
      );
      assert.ok(
        bounds.some((b) =>
          point.every((v, a) => v >= b.min[a] - 1e-5 && v <= b.max[a] + 1e-5),
        ),
        "Faction mesh outside solid volumes",
      );
    }
  }
}
const neutralPose = createGameState();
assert.deepEqual(
  createTank(neutralPose, 1, 0, dummyTexture),
  createTank(neutralPose, 1, 0, dummyTexture, { showPowerBars: true }),
);
assert.notDeepEqual(
  createTank(neutralPose, 1, 0, dummyTexture),
  createTank(neutralPose, 1, 1, dummyTexture),
);
console.log(
  "OK: faction skins preserve collider bounds, cannon transforms and player color selection.",
);

// Camouflage is exclusive to the default player skin; V retains four neutral tints.
const camoTexture = {};
assert.equal(TANK_COLORS.length, 5);
const camoTank = createTank(neutralPose, 1, 0, dummyTexture, {
  camouflage: camoTexture,
});
assert.equal(camoTank.filter((o) => o.texture === camoTexture).length, 5);
for (let i = 1; i < TANK_COLORS.length; i++) {
  const parts = createTank(neutralPose, 1, i, dummyTexture, {
    camouflage: camoTexture,
  });
  assert.ok(parts.every((o) => o.texture !== camoTexture));
  assert.equal(parts.filter((o) => o.texture === dummyTexture).length, 5);
}
for (const faction of ["void", "magitek"]) {
  const parts = createTank(neutralPose, 1, 0, dummyTexture, {
    faction,
    camouflage: camoTexture,
  });
  assert.ok(parts.every((o) => o.texture !== camoTexture));
}
console.log(
  "OK: pointed Void horns fit their solid bounds; player camouflage preserves neutral color choices.",
);
