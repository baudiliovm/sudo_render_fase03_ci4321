import { CHASSIS, PROJECTILE, TURRET } from "../config/gameplay";
import { droneOffset } from "./drone-motion";
import type {
  BattlefieldLayout,
  BattlefieldObstacle,
  TankPose,
  Vec3,
} from "./types";

export interface Aabb {
  min: Vec3;
  max: Vec3;
}

// A conservative AABB around the rotated chassis, separate from the turret and barrel.
export function tankBounds(pose: TankPose): Aabb {
  const c = Math.abs(Math.cos(pose.bodyYaw));
  const s = Math.abs(Math.sin(pose.bodyYaw));
  const hx = (CHASSIS.width * c + CHASSIS.length * s) / 2;
  const hz = (CHASSIS.width * s + CHASSIS.length * c) / 2;
  return {
    min: [pose.x - hx, pose.y, pose.z - hz],
    max: [pose.x + hx, pose.y + 1.32, pose.z + hz],
  };
}

export function getObstacleBounds(
  obstacles: readonly BattlefieldObstacle[],
): readonly Aabb[] {
  return obstacles.map((o) => ({
    min: [o.x - o.width / 2, o.baseY ?? 0, o.z - o.depth / 2],
    max: [o.x + o.width / 2, (o.baseY ?? 0) + o.height, o.z + o.depth / 2],
  }));
}

/** Strict overlap on all axes. Contact alone is not penetration.
 * Returns an XZ correction vector along the shortest separating axis. */
export function intersectAabb(a: Aabb, b: Aabb): readonly [boolean, Vec3] {
  for (let i = 0; i < 3; i++) {
    if (a.max[i] <= b.min[i] || a.min[i] >= b.max[i]) return [false, [0, 0, 0]];
  }
  const corrections: Vec3[] = [
    [b.min[0] - a.max[0], 0, 0],
    [b.max[0] - a.min[0], 0, 0],
    [0, 0, b.min[2] - a.max[2]],
    [0, 0, b.max[2] - a.min[2]],
  ];
  return [
    true,
    corrections.reduce((best, next) =>
      Math.hypot(...next) < Math.hypot(...best) ? next : best,
    ),
  ];
}

function overlaps(a: Aabb, b: Aabb): boolean {
  return (
    a.min[0] < b.max[0] &&
    a.max[0] > b.min[0] &&
    a.min[1] < b.max[1] &&
    a.max[1] > b.min[1] &&
    a.min[2] < b.max[2] &&
    a.max[2] > b.min[2]
  );
}

export function barrelSegment(pose: TankPose): readonly [Vec3, Vec3] {
  const yaw = pose.bodyYaw + pose.turretYaw;
  const pitch = (pose.elevation * Math.PI) / 180;
  const start: Vec3 = [pose.x, pose.y + TURRET.pivotHeight, pose.z];
  // Include the loaded projectile and the eye just beyond the muzzle.
  const length = TURRET.barrelLength + 2 * PROJECTILE.radius;
  const horizontal = Math.cos(pitch) * length;
  return [
    start,
    [
      pose.x - Math.sin(yaw) * horizontal,
      start[1] + Math.sin(pitch) * length,
      pose.z - Math.cos(yaw) * horizontal,
    ],
  ];
}

/** Segment vs expanded AABB, using a slab interval along the segment. */
export function segmentIntersectsAabb(
  a: Vec3,
  b: Vec3,
  box: Aabb,
  radius = 0,
): boolean {
  let low = 0,
    high = 1;
  for (let i = 0; i < 3; i++) {
    const min = box.min[i] - radius,
      max = box.max[i] + radius;
    const d = b[i] - a[i];
    if (Math.abs(d) < 1e-10) {
      if (a[i] < min || a[i] > max) return false;
      continue;
    }
    const t0 = (min - a[i]) / d,
      t1 = (max - a[i]) / d;
    low = Math.max(low, Math.min(t0, t1));
    high = Math.min(high, Math.max(t0, t1));
    if (low > high) return false;
  }
  return true;
}

function turretBounds(pose: TankPose): Aabb {
  return {
    min: [pose.x - 1.16, pose.y + 1.25, pose.z - 1.16],
    max: [pose.x + 1.16, pose.y + 2.17, pose.z + 1.16],
  };
}

// Cached static colliders; use the same layout for rendering and physics.
const solidCache = new WeakMap<BattlefieldLayout, readonly Aabb[]>();
function baseSolidBounds(layout: BattlefieldLayout): readonly Aabb[] {
  const previous = solidCache.get(layout);
  if (previous) return previous;
  const bounds = [...getObstacleBounds(layout.obstacles)];
  for (const tank of layout.parkedTanks) {
    const pose = { ...tank, y: tank.y ?? 0 };
    const [a, b] = barrelSegment(pose);
    const pad = 0.26;
    const gun: Aabb = {
      min: [
        Math.min(a[0], b[0]) - pad,
        Math.min(a[1], b[1]) - pad,
        Math.min(a[2], b[2]) - pad,
      ],
      max: [
        Math.max(a[0], b[0]) + pad,
        Math.max(a[1], b[1]) + pad,
        Math.max(a[2], b[2]) + pad,
      ],
    };
    // The Void faction has raised solid horns; only its parked turret grows.
    const turret = turretBounds(pose);
    bounds.push(
      tankBounds(pose),
      tank.x < 0
        ? { ...turret, max: [turret.max[0], pose.y + 2.66, turret.max[2]] }
        : turret,
      gun,
    );
  }
  solidCache.set(layout, bounds);
  return bounds;
}

/** Without a time, return the cached reference boxes. With a time, translate
 * only drones; the order of colliders is unchanged. */
export function getSolidBounds(
  layout: BattlefieldLayout,
  time?: number,
): readonly Aabb[] {
  const base = baseSolidBounds(layout);
  if (time === undefined || !layout.obstacles.some((o) => o.kind === "air"))
    return base;
  return base.map((box, index) => {
    if (layout.obstacles[index]?.kind !== "air") return box;
    const [x, y, z] = droneOffset(index, layout.seed, time);
    return {
      min: [box.min[0] + x, box.min[1] + y, box.min[2] + z],
      max: [box.max[0] + x, box.max[1] + y, box.max[2] + z],
    };
  });
}

export function blockedAgainst(
  pose: TankPose,
  solids: readonly Aabb[],
): boolean {
  const body = tankBounds(pose),
    turret = turretBounds(pose);
  const [start, end] = barrelSegment(pose);
  return solids.some(
    (box) =>
      overlaps(body, box) ||
      overlaps(turret, box) ||
      segmentIntersectsAabb(start, end, box, 0.3),
  );
}

export function blocked(
  pose: TankPose,
  obstacles: readonly BattlefieldObstacle[] = [],
): boolean {
  return blockedAgainst(pose, getObstacleBounds(obstacles));
}
