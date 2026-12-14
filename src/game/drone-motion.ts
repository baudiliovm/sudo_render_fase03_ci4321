import { PROJECTILE, TURRET } from "../config/gameplay";
import type { Vec3 } from "./types";

export const DRONE_SWAY = { x: 0.65, y: 0.18, z: 0.35 } as const;
// Hover above even the fully raised barrel, loaded ball and collision padding.
export const DRONE_MIN_BASE =
  TURRET.pivotHeight +
  TURRET.barrelLength +
  2 * PROJECTILE.radius +
  0.3 +
  DRONE_SWAY.y +
  0.1;

/** Shared, deterministic translation of a drone, in world coordinates. */
export function droneOffset(index: number, seed: number, time: number): Vec3 {
  const phase = ((seed >>> 0) % 997) * 0.031 + index * 2.39996;
  const frequency = 0.9 + (index % 4) * 0.09;
  return [
    DRONE_SWAY.x * Math.sin(time * frequency + phase),
    DRONE_SWAY.y * Math.sin(time * 1.4 + phase),
    DRONE_SWAY.z * Math.cos(time * 0.75 + phase),
  ];
}
