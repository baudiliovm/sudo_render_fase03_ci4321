import { AIMING } from "../config/gameplay";
import { blockedAgainst, getObstacleBounds, type Aabb } from "./collision";
import type {
  AimingInput,
  BattlefieldObstacle,
  CameraMode,
  TankPose,
} from "./types";

function angleWrap(angle: number): number {
  const tau = 2 * Math.PI;
  return ((((angle + Math.PI) % tau) + tau) % tau) - Math.PI;
}

export function moveTank(
  pose: TankPose,
  input: AimingInput,
  dt: number,
  cameraMode?: CameraMode,
  obstacles: readonly BattlefieldObstacle[] = [],
  solids: readonly Aabb[] = getObstacleBounds(obstacles),
): TankPose {
  const next: TankPose = {
    x: pose.x,
    y: pose.y,
    z: pose.z,
    bodyYaw: pose.bodyYaw,
    turretYaw: pose.turretYaw,
    elevation: pose.elevation,
  };
  if (
    dt <= 0 ||
    !(input.drive || input.bodyTurn || input.turretTurn || input.elevation)
  )
    return next;

  // Check each axis and joint at 60 Hz or faster, including turret rotations.
  const steps = Math.max(1, Math.ceil(dt * 60));
  const h = dt / steps;
  const accept = (candidate: TankPose): void => {
    if (!blockedAgainst(candidate, solids)) Object.assign(next, candidate);
  };
  for (let i = 0; i < steps; i++) {
    const oldYaw = next.bodyYaw;
    if (input.bodyTurn)
      accept({
        ...next,
        bodyYaw: next.bodyYaw + input.bodyTurn * AIMING.bodyTurnSpeed * h,
      });
    if (input.turretTurn)
      accept({
        ...next,
        turretYaw:
          next.turretYaw + input.turretTurn * AIMING.turretTurnSpeed * h,
      });
    if (input.elevation)
      accept({
        ...next,
        elevation: Math.max(
          AIMING.minElevation,
          Math.min(
            AIMING.maxElevation,
            next.elevation + input.elevation * AIMING.elevationSpeed * h,
          ),
        ),
      });

    if (!input.drive) continue;
    let heading = (oldYaw + next.bodyYaw) / 2;
    if (cameraMode === "barrel") {
      const aim = next.bodyYaw + next.turretYaw;
      const delta = angleWrap(next.turretYaw);
      const maxAlign = AIMING.bodyTurnSpeed * 1.5 * h;
      const turn = Math.max(-maxAlign, Math.min(maxAlign, delta));
      // Compensate turret rotation, so the sight stays fixed in world space.
      accept({
        ...next,
        bodyYaw: next.bodyYaw + turn,
        turretYaw: aim - next.bodyYaw - turn,
      });
      heading = next.bodyYaw + next.turretYaw;
    }
    const distance = input.drive * AIMING.movementSpeed * h;
    accept({ ...next, x: next.x - Math.sin(heading) * distance });
    accept({ ...next, z: next.z - Math.cos(heading) * distance });
  }
  return next;
}
