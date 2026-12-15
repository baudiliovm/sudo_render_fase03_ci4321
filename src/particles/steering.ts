import type { ReadonlyVec3, vec3 } from "gl-matrix";

export interface KinematicSteering {
  kind: "seek" | "arrive";
  target: ReadonlyVec3;
  maxSpeed: number;
  /** Time to close the remaining distance at the requested arrival speed. */
  timeToTarget?: number;
}

// Kinematic steering chooses a velocity directly, rather than a force.
// Limit the final step so a particle never overshoots its destination.
export function steerVelocity(
  out: vec3,
  position: ReadonlyVec3,
  steering: KinematicSteering,
  dt: number,
): void {
  const dx = steering.target[0] - position[0];
  const dy = steering.target[1] - position[1];
  const dz = steering.target[2] - position[2];
  const distance = Math.hypot(dx, dy, dz);
  if (distance < 1e-6 || dt <= 0) {
    out[0] = out[1] = out[2] = 0;
    return;
  }
  const requested = steering.kind === "arrive"
    ? Math.min(steering.maxSpeed, distance / Math.max(dt, steering.timeToTarget ?? 0.6))
    : steering.maxSpeed;
  const factor = Math.min(requested, distance / dt) / distance;
  out[0] = dx * factor;
  out[1] = dy * factor;
  out[2] = dz * factor;
}
