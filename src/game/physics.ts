import { PROJECTILE } from "../config/gameplay";
import { getTankTransforms } from "../scene/turret";
import type { Aabb } from "./collision";
import type { ActiveProjectile, PowerLevel, TankPose, Vec3 } from "./types";

export function launchProjectile(
  pose: TankPose,
  powerLevel: PowerLevel,
): ActiveProjectile {
  const { muzzle } = getTankTransforms(pose);
  const speed = PROJECTILE.speeds[powerLevel - 1];
  const direction: Vec3 = [-muzzle[8], -muzzle[9], -muzzle[10]];

  // The ball starts just beyond the barrel mouth, as when it is loaded.
  const origin: Vec3 = [
    muzzle[12] + direction[0] * PROJECTILE.radius,
    muzzle[13] + direction[1] * PROJECTILE.radius,
    muzzle[14] + direction[2] * PROJECTILE.radius,
  ];

  return {
    origin,
    velocity: [
      direction[0] * speed,
      direction[1] * speed,
      direction[2] * speed,
    ],
    elapsed: 0,
  };
}

export function projectilePosition(
  shot: ActiveProjectile,
  time = shot.elapsed,
): Vec3 {
  return [
    shot.origin[0] + shot.velocity[0] * time,
    shot.origin[1] +
      shot.velocity[1] * time -
      0.5 * PROJECTILE.gravity * time * time,
    shot.origin[2] + shot.velocity[2] * time,
  ];
}

export type Impact =
  | { kind: "target"; index: number; time: number }
  | { kind: "ground"; time: number }
  | { kind: "obstacle"; index: number; time: number };

function distanceSquared(
  shot: ActiveProjectile,
  centerAt: (time: number) => Vec3,
  time: number,
): number {
  const point = projectilePosition(shot, time);
  const center = centerAt(time);
  return (
    (point[0] - center[0]) ** 2 +
    (point[1] - center[1]) ** 2 +
    (point[2] - center[2]) ** 2
  );
}

/** Look for the first intersection along the projectile path. */
function sphereContact(
  shot: ActiveProjectile,
  centerAt: (time: number) => Vec3,
  combinedRadius: number,
  start: number,
  end: number,
): number | null {
  const radiusSquared = combinedRadius * combinedRadius;
  if (distanceSquared(shot, centerAt, start) <= radiusSquared) return start;

  // Test intermediate positions as well as the end of the frame.
  const steps = Math.max(1, Math.ceil((end - start) * 240));
  let previous = start;
  for (let i = 1; i <= steps; i++) {
    const current = start + ((end - start) * i) / steps;
    if (distanceSquared(shot, centerAt, current) <= radiusSquared) {
      let low = previous;
      let high = current;
      for (let k = 0; k < 24; k++) {
        const middle = (low + high) / 2;
        if (distanceSquared(shot, centerAt, middle) <= radiusSquared) {
          high = middle;
        } else {
          low = middle;
        }
      }
      return high;
    }
    previous = current;
  }
  return null;
}

/** Earliest contact with an AABB inflated by the projectile radius.
 * X/Z are linear; Y is quadratic. Intersect the time intervals analytically
 * rather than relying on the frame's final position. Corner contacts are
 * intentionally conservative because an inflated AABB encloses the sphere.
 */
export function projectileBoxContact(
  shot: ActiveProjectile,
  box: Aabb,
  start: number,
  end: number,
): number | null {
  const radius = PROJECTILE.radius;
  let low = start,
    high = end;
  for (const axis of [0, 2]) {
    const min = box.min[axis] - radius,
      max = box.max[axis] + radius;
    const origin = shot.origin[axis],
      speed = shot.velocity[axis];
    if (Math.abs(speed) < 1e-10) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const a = (min - origin) / speed,
      b = (max - origin) / speed;
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
    if (low > high) return null;
  }
  const minY = box.min[1] - radius,
    maxY = box.max[1] + radius;
  const y = (t: number) =>
    shot.origin[1] + shot.velocity[1] * t - 0.5 * PROJECTILE.gravity * t * t;
  const times = [low, high];
  for (const bound of [minY, maxY]) {
    const d =
      shot.velocity[1] ** 2 + 2 * PROJECTILE.gravity * (shot.origin[1] - bound);
    if (d < 0) continue;
    const root = Math.sqrt(d);
    for (const t of [
      (shot.velocity[1] - root) / PROJECTILE.gravity,
      (shot.velocity[1] + root) / PROJECTILE.gravity,
    ]) {
      if (t >= low && t <= high) times.push(t);
    }
  }
  times.sort((a, b) => a - b);
  for (let i = 0; i < times.length; i++) {
    const t = times[i],
      value = y(t);
    if (value >= minY - 1e-8 && value <= maxY + 1e-8) return t;
    if (i + 1 < times.length) {
      const middleY = y((t + times[i + 1]) / 2);
      if (middleY >= minY && middleY <= maxY) return t;
    }
  }
  return null;
}

/** Approximate smooth drone translations by short linear segments. In each
 * segment the existing analytic ballistic/AABB test runs in relative space. */
export function movingBoxContact(
  shot: ActiveProjectile,
  box: Aabb,
  start: number,
  end: number,
  offsetAt: (time: number) => Vec3,
): number | null {
  const steps = Math.max(1, Math.ceil((end - start) * 240));
  let a = start,
    offset = offsetAt(a);
  for (let i = 1; i <= steps; i++) {
    const b = start + ((end - start) * i) / steps,
      next = offsetAt(b);
    const h = b - a;
    const v: Vec3 =
      h > 0
        ? [
            (next[0] - offset[0]) / h,
            (next[1] - offset[1]) / h,
            (next[2] - offset[2]) / h,
          ]
        : [0, 0, 0];
    const relative: ActiveProjectile = {
      origin: [
        shot.origin[0] - offset[0] + v[0] * a,
        shot.origin[1] - offset[1] + v[1] * a,
        shot.origin[2] - offset[2] + v[2] * a,
      ],
      velocity: [
        shot.velocity[0] - v[0],
        shot.velocity[1] - v[1],
        shot.velocity[2] - v[2],
      ],
      elapsed: shot.elapsed,
    };
    const contact = projectileBoxContact(relative, box, a, b);
    if (contact !== null) return contact;
    a = b;
    offset = next;
  }
  return null;
}

export function firstImpact(
  shot: ActiveProjectile,
  start: number,
  end: number,
  targets: readonly { readonly position: Vec3; readonly radius: number }[],
  hitTargets: readonly boolean[],
  targetAt?: (index: number, time: number) => Vec3,
  solids: readonly Aabb[] = [],
  movingOffsetAt?: (index: number, time: number) => Vec3 | undefined,
): Impact | null {
  const groundDiscriminant =
    shot.velocity[1] ** 2 +
    2 * PROJECTILE.gravity * (shot.origin[1] - PROJECTILE.radius);
  const groundTime =
    (shot.velocity[1] + Math.sqrt(Math.max(0, groundDiscriminant))) /
    PROJECTILE.gravity;

  let first: Impact | null =
    groundTime >= start && groundTime <= end
      ? { kind: "ground", time: groundTime }
      : null;

  // Solids win ties so that a target cannot be hit through an obstacle.
  for (let index = 0; index < solids.length; index++) {
    const until = Math.min(end, first?.time ?? end);
    const contact =
      movingOffsetAt?.(index, start) !== undefined
        ? movingBoxContact(
            shot,
            solids[index],
            start,
            until,
            (t) => movingOffsetAt(index, t)!,
          )
        : projectileBoxContact(shot, solids[index], start, until);
    if (contact !== null && (first === null || contact <= first.time)) {
      first = { kind: "obstacle", index, time: contact };
    }
  }
  for (let index = 0; index < targets.length; index++) {
    if (hitTargets[index]) continue;
    const target = targets[index];
    const contact = sphereContact(
      shot,
      (time) => targetAt?.(index, time) ?? target.position,
      target.radius + PROJECTILE.radius,
      start,
      Math.min(end, first?.time ?? end),
    );
    if (contact !== null && (first === null || contact < first.time)) {
      first = { kind: "target", index, time: contact };
    }
  }
  return first;
}
