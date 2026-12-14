import { TARGET_BASES } from "../config/scene";
import type { Difficulty, TargetPlacement, Vec3 } from "./types";

// The positions and motion envelope are shared with procedural placement.
export function targetMotionEnvelope(
  difficulty: Difficulty,
): readonly [number, number] {
  return difficulty === "normal"
    ? [0, 0]
    : difficulty === "hard"
      ? [2.25, 0]
      : [3.6, 3.2];
}

// A pure integer hash: the same seed, target and waypoint give the same result.
function unit(
  seed: number,
  index: number,
  step: number,
  channel: number,
): number {
  let n =
    (seed ^
      Math.imul(index + 1, 0x9e3779b1) ^
      Math.imul(step + 1, 0x85ebca6b) ^
      Math.imul(channel + 1, 0xc2b2ae35)) >>>
    0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const SLOT = 3.4;
// Advance only the extreme motion clock, preserving its spatial envelope.
const EXTREME_SPEED = 2.4;

function boundary(seed: number, index: number, step: number): number {
  return step === 0
    ? 0
    : step * SLOT + (unit(seed, index, step, 3) - 0.5) * 1.3;
}

function waypoint(
  seed: number,
  index: number,
  step: number,
): readonly [number, number] {
  if (step < 0) return [0, 0];
  const [dx, dz] = targetMotionEnvelope("extreme");
  // Avoid tiny waypoints, alternate the X side, and vary depth independently.
  const sign = (step + index) % 2 === 0 ? 1 : -1;
  return [
    sign * dx * (0.4 + 0.6 * unit(seed, index, step, 0)),
    dz * (2 * unit(seed, index, step, 1) - 1),
  ];
}

export function getTargetPosition(
  index: number,
  difficulty: Difficulty,
  time: number,
  bases: readonly TargetPlacement[] = TARGET_BASES,
  seed = 0,
): Vec3 {
  const [x, y, z] = bases[index].position;
  if (difficulty === "normal") return [x, y, z];
  const t = Math.max(0, time) * (difficulty === "extreme" ? EXTREME_SPEED : 1);
  if (difficulty === "hard") {
    const direction = index % 2 === 0 ? 1 : -1;
    return [
      x + direction * 2.25 * Math.sin(1.45 * (1 + index * 0.12) * t),
      y,
      z,
    ];
  }
  // Jitter the segment boundaries without accumulating time or state.
  let step = Math.floor(t / SLOT);
  if (t < boundary(seed, index, step)) step--;
  else if (t >= boundary(seed, index, step + 1)) step++;
  const start = boundary(seed, index, step);
  const duration = boundary(seed, index, step + 1) - start;
  const local = t - start;

  // Most segments never stop. Rare short holds occur inside a segment,
  // rather than predictably at its end. Position stays continuous.
  const pause =
    unit(seed, index, step, 4) < 0.22
      ? 0.1 + 0.1 * unit(seed, index, step, 5)
      : 0;
  const movingDuration = duration - pause;
  const pauseAt = movingDuration * (0.25 + 0.5 * unit(seed, index, step, 6));
  const movingTime = local - Math.max(0, Math.min(pause, local - pauseAt));
  const u = Math.max(0, Math.min(1, movingTime / movingDuration));

  // A monotone time warp: varying speed, no mandatory zero-speed endpoints.
  // At the next waypoint the direction can reverse abruptly.
  const amplitude = 0.35 + 0.25 * unit(seed, index, step, 7);
  const phase = 2 * Math.PI * unit(seed, index, step, 8);
  const progress =
    u +
    (amplitude * (Math.sin(2 * Math.PI * u + phase) - Math.sin(phase))) /
      (2 * Math.PI);
  const a = waypoint(seed, index, step - 1),
    b = waypoint(seed, index, step);
  return [
    x + (b[0] - a[0]) * progress + a[0],
    y,
    z + (b[1] - a[1]) * progress + a[1],
  ];
}
