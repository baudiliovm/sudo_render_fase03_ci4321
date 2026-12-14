import { COMMANDERS, GROUND, TARGET_BASES } from "../config/scene";
import { DRONE_MIN_BASE, DRONE_SWAY } from "./drone-motion";
import { targetMotionEnvelope } from "./targets";
import type {
  BattlefieldLayout,
  BattlefieldObstacle,
  BushPlacement,
  Difficulty,
  PropTankPlacement,
  TargetPlacement,
} from "./types";

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function hash(ix: number, iz: number, seed: number): number {
  let x = ix * 374761393 + iz * 668265263 + seed * 69069;
  x = (x ^ (x >>> 13)) >>> 0;
  x = Math.imul(x, 1274126177) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, z: number, seed: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = smoothstep(x - x0);
  const tz = smoothstep(z - z0);
  const a = hash(x0, z0, seed);
  const b = hash(x0 + 1, z0, seed);
  const c = hash(x0, z0 + 1, seed);
  const d = hash(x0 + 1, z0 + 1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
}

function distance2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

function insideRect(
  x: number,
  z: number,
  width: number,
  depth: number,
  other: BattlefieldObstacle,
  padding = 0,
): boolean {
  return (
    Math.abs(x - other.x) < (width + other.width) / 2 + padding &&
    Math.abs(z - other.z) < (depth + other.depth) / 2 + padding
  );
}

function randomIn(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

function generateTargets(
  difficulty: Difficulty,
  seed: number,
): TargetPlacement[] {
  if (difficulty === "normal")
    return TARGET_BASES.map((target) => ({ ...target }));
  const rng = mulberry32(seed ^ 0xa51c9e33);
  return TARGET_BASES.map((target, index) => {
    const [x, y, z] = target.position;
    const spread = difficulty === "hard" ? 1.65 : 2.3;
    const depth = index * 1.6;
    return {
      radius: target.radius,
      position: [
        x * spread + randomIn(rng, -1.8, 1.8),
        y,
        z - depth + randomIn(rng, -1.0, 1.0),
      ],
    };
  });
}

function generateObstacles(
  difficulty: Difficulty,
  seed: number,
  targets: readonly TargetPlacement[],
): BattlefieldObstacle[] {
  if (difficulty !== "normal")
    return generateChallengingObstacles(difficulty, seed, targets);
  const rng = mulberry32(seed ^ 0x73e2a551);
  const count = 6;
  const halfWidth = GROUND.size[0] / 2 - 6;
  const halfDepth = GROUND.size[2] / 2 - 8;
  const obstacles: BattlefieldObstacle[] = [];
  let attempts = 0;
  while (obstacles.length < count && attempts < 1200) {
    attempts++;
    const x = randomIn(
      rng,
      GROUND.center[0] - halfWidth,
      GROUND.center[0] + halfWidth,
    );
    const z = randomIn(
      rng,
      GROUND.center[2] - halfDepth,
      GROUND.center[2] + halfDepth,
    );
    const density = valueNoise(
      (x + 100) * 0.12,
      (z + 100) * 0.12,
      seed ^ 0x19a4,
    );
    if (density < 0.42) continue;

    const wall = density > 0.72 || rng() > 0.58;
    const horizontal = rng() > 0.5;
    const obstacle: BattlefieldObstacle = wall
      ? {
          x,
          z,
          width: horizontal ? randomIn(rng, 5.8, 7.4) : 1.5,
          depth: horizontal ? 1.5 : randomIn(rng, 5.8, 7.4),
          height: 2.5,
          kind: "wall",
        }
      : {
          x,
          z,
          width: randomIn(rng, 2.7, 3.4),
          depth: randomIn(rng, 2.7, 3.4),
          height: randomIn(rng, 2.7, 3.5),
          kind: "crate",
        };

    if (distance2(x, z, 0, 0) < 10.5 ** 2) continue;
    // Keep the original launch positions and the moving target corridor clear.
    if (
      Math.abs(x) < 12 + obstacle.width / 2 &&
      z > -46 - obstacle.depth / 2 &&
      z < 5 + obstacle.depth / 2
    )
      continue;
    if (
      inFactionLane(obstacle) ||
      nearCommander(x, z, obstacle.width, obstacle.depth)
    )
      continue;
    if (
      targets.some(
        (target) =>
          distance2(x, z, target.position[0], target.position[2]) < 5.4 ** 2,
      )
    )
      continue;
    if (
      obstacles.some((other) =>
        insideRect(x, z, obstacle.width, obstacle.depth, other, 4.5),
      )
    )
      continue;

    obstacles.push(obstacle);
  }
  return obstacles;
}

/** Select each solid from a bounded candidate pool. Higher scores favor the
 * shooting area and especially the approach side of each target. */
function generateChallengingObstacles(
  difficulty: "hard" | "extreme",
  seed: number,
  targets: readonly TargetPlacement[],
): BattlefieldObstacle[] {
  const rng = mulberry32(seed ^ 0x73e2a551);
  const droneCount = difficulty === "hard" ? 2 : 4;
  const count = 8 + droneCount;
  const [motionX, motionZ] = targetMotionEnvelope(difficulty);
  const obstacles: BattlefieldObstacle[] = [];
  for (let slot = 0; slot < count; slot++) {
    const air = slot < droneCount;
    let best: BattlefieldObstacle | undefined;
    let bestScore = -Infinity;
    // Once a valid candidate exists, finish its pool of 64 to find a good score.
    // More pools are a bounded fallback for crowded arrangements.
    for (let attempt = 0; attempt < 1024; attempt++) {
      if (attempt >= 64 && attempt % 64 === 0 && best) break;
      const target =
        targets[(slot + (attempt % targets.length)) % targets.length];
      const [tx, , tz] = target.position;
      const near = air || rng() < 0.78;
      const x = near ? tx + randomIn(rng, -13, 13) : randomIn(rng, -33, 33);
      const z = near ? tz + randomIn(rng, -8, 16) : randomIn(rng, -87, 17);
      const density = valueNoise(
        (x + 100) * 0.12,
        (z + 100) * 0.12,
        seed ^ 0x19a4,
      );
      const wall = rng() < 0.6;
      const horizontal = rng() < 0.72;
      const obstacle: BattlefieldObstacle = air
        ? {
            x,
            z,
            width: randomIn(rng, 3.0, 5.0),
            depth: randomIn(rng, 1.0, 1.5),
            height: randomIn(rng, 0.9, 1.3),
            baseY: randomIn(rng, DRONE_MIN_BASE, 6.1),
            kind: "air",
          }
        : wall
          ? {
              x,
              z,
              width: horizontal ? randomIn(rng, 5.0, 7.0) : 1.5,
              depth: horizontal ? 1.5 : randomIn(rng, 5.0, 7.0),
              height: randomIn(rng, 2.3, 3.1),
              kind: "wall",
            }
          : {
              x,
              z,
              width: randomIn(rng, 2.7, 3.4),
              depth: randomIn(rng, 2.7, 3.4),
              height: randomIn(rng, 2.7, 3.5),
              kind: "crate",
            };
      // Reserve the entire swept footprint, not just the hover center.
      const width = obstacle.width + (air ? 2 * DRONE_SWAY.x : 0);
      const depth = obstacle.depth + (air ? 2 * DRONE_SWAY.z : 0);
      if (
        Math.abs(x) + width / 2 > 36 ||
        z - depth / 2 < -91 ||
        z + depth / 2 > 21
      )
        continue;
      // Protect the entire spawn, formation lanes and the hidden statue.
      if (Math.abs(x) < 8 + width / 2 && Math.abs(z) < 8 + depth / 2) continue;
      if (
        inFactionLane({ ...obstacle, width, depth }) ||
        nearCommander(x, z, width, depth)
      )
        continue;
      // Reserve each target's entire possible XZ sweep, including its radius.
      if (
        targets.some(
          (t) =>
            Math.abs(x - t.position[0]) <
              motionX + t.radius + width / 2 + 0.6 &&
            Math.abs(z - t.position[2]) < motionZ + t.radius + depth / 2 + 0.6,
        )
      )
        continue;
      // A generous gap between footprints lets the player choose a different path.
      if (
        obstacles.some((other) =>
          insideRect(
            x,
            z,
            width,
            depth,
            other,
            4.5 + (other.kind === "air" ? DRONE_SWAY.x : 0),
          ),
        )
      )
        continue;
      let score = -Infinity;
      for (const t of targets) {
        const dx = x - t.position[0],
          dz = z - t.position[2];
        const distance = Math.hypot(dx, dz);
        // Prefer an obstacle at a moderate distance, especially in front of
        // the target (toward the player's initial position). Noise adds variety.
        const proximity = Math.max(0, 1 - Math.abs(distance - 9) / 16);
        const front = dz > 0 ? 1 : 0;
        const alignment = Math.max(0, 1 - Math.abs(dx) / 12);
        score = Math.max(score, 3 * proximity + 1.1 * front + 0.75 * alignment);
      }
      score += density * 0.55 + rng() * 0.35;
      if (score > bestScore) {
        best = obstacle;
        bestScore = score;
      }
    }
    if (best) obstacles.push(best);
  }
  return obstacles;
}

function generateBushes(
  difficulty: Difficulty,
  seed: number,
  obstacles: readonly BattlefieldObstacle[],
  targets: readonly TargetPlacement[],
  parkedTanks: readonly PropTankPlacement[],
): BushPlacement[] {
  const rng = mulberry32(seed ^ 0x91826f51);
  const desired =
    difficulty === "normal" ? 12 : difficulty === "hard" ? 16 : 20;
  const bushes: BushPlacement[] = [];
  const halfWidth = GROUND.size[0] / 2 - 3;
  const halfDepth = GROUND.size[2] / 2 - 4;
  let attempts = 0;
  while (bushes.length < desired && attempts < 1600) {
    attempts++;
    const x = randomIn(
      rng,
      GROUND.center[0] - halfWidth,
      GROUND.center[0] + halfWidth,
    );
    const z = randomIn(
      rng,
      GROUND.center[2] - halfDepth,
      GROUND.center[2] + halfDepth,
    );
    const density = valueNoise(
      (x + 200) * 0.14,
      (z + 200) * 0.14,
      seed ^ 0x4219c1,
    );
    if (density < 0.48) continue;
    if (distance2(x, z, 0, 0) < 7.5 ** 2) continue;
    if (
      targets.some(
        (target) =>
          distance2(x, z, target.position[0], target.position[2]) < 3.7 ** 2,
      )
    )
      continue;
    const width = randomIn(rng, 2.4, 4.6);
    if (nearCommander(x, z, width, width)) continue;
    if (
      parkedTanks.some(
        (tank) => distance2(x, z, tank.x, tank.z) < (3.3 + width / 2) ** 2,
      )
    )
      continue;
    if (
      obstacles.some((obstacle) =>
        insideRect(x, z, width, width * 0.8, obstacle, 1.2),
      )
    )
      continue;
    if (
      bushes.some(
        (other) =>
          distance2(x, z, other.x, other.z) <
          ((width + other.width) * 0.55) ** 2,
      )
    )
      continue;
    bushes.push({ x, z, width });
  }
  return bushes;
}

// The tank mesh faces local -Z. These paired rows lie behind the shooting range.
const FACTION_ROWS = [-55, -68, -81] as const;

function generateParkedTanks(seed: number): PropTankPlacement[] {
  const rng = mulberry32(seed ^ 0x2fa01d7);
  const left: PropTankPlacement[] = [];
  const right: PropTankPlacement[] = [];
  for (const z of FACTION_ROWS) {
    left.push({
      x: randomIn(rng, -24, -19),
      z,
      bodyYaw: -Math.PI / 2,
      turretYaw: 0,
      elevation: 5,
      colorIndex: left.length % 2,
    });
    right.push({
      x: randomIn(rng, 19, 24),
      z,
      bodyYaw: Math.PI / 2,
      turretYaw: 0,
      elevation: 5,
      colorIndex: 2 + (right.length % 2),
    });
  }
  return [...left, ...right];
}

// Reserve the entire row, including barrel clearance and room for the tracer.
// The rectangular check accounts for the full candidate obstacle footprint.
function inFactionLane(o: BattlefieldObstacle): boolean {
  return (
    Math.abs(o.x) < 28 + o.width / 2 &&
    FACTION_ROWS.some((z) => Math.abs(o.z - z) < 3.8 + o.depth / 2)
  );
}

function nearCommander(
  x: number,
  z: number,
  width: number,
  depth: number,
): boolean {
  return (
    Math.abs(Math.abs(x) - COMMANDERS.x) < COMMANDERS.clearance + width / 2 &&
    Math.abs(z - COMMANDERS.z) < COMMANDERS.clearance + depth / 2
  );
}

export function nextBattlefieldSeed(
  previousSeed: number,
  difficulty: Difficulty,
): number {
  if (difficulty === "normal") return 1001;
  return previousSeed === 0
    ? difficulty === "hard"
      ? 2001
      : 3001
    : (previousSeed + 1) >>> 0;
}

export function generateBattlefield(
  difficulty: Difficulty,
  seed: number,
): BattlefieldLayout {
  const targets = generateTargets(difficulty, seed);
  const obstacles = generateObstacles(difficulty, seed, targets);
  const parkedTanks = generateParkedTanks(seed);
  const bushes = generateBushes(
    difficulty,
    seed,
    obstacles,
    targets,
    parkedTanks,
  );
  return { seed, obstacles, bushes, parkedTanks, targets };
}
