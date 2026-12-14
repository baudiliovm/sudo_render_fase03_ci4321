import { mat4 } from "gl-matrix";
import { PROJECTILE } from "../config/gameplay";
import { COLORS } from "../config/scene";
import { projectilePosition } from "../game/physics";
import type { ActiveProjectile, TankPose } from "../game/types";
import type { SceneObject } from "../rendering/types";
import { getTankTransforms } from "./turret";

function createLoadedProjectile(pose: TankPose): SceneObject {
  const { muzzle } = getTankTransforms(pose);
  // Offset by the radius so the sphere rests against the mouth of the tube.
  const model = mat4.translate(mat4.create(), muzzle, [
    0,
    0,
    -PROJECTILE.radius,
  ]);
  mat4.scale(model, model, [
    PROJECTILE.radius,
    PROJECTILE.radius,
    PROJECTILE.radius,
  ]);
  return { mesh: "sphere", model, color: COLORS.projectile };
}

export function createProjectile(
  pose: TankPose,
  shot: ActiveProjectile | null,
): SceneObject {
  if (shot === null) return createLoadedProjectile(pose);
  const model = mat4.fromTranslation(mat4.create(), projectilePosition(shot));
  mat4.scale(model, model, [
    PROJECTILE.radius,
    PROJECTILE.radius,
    PROJECTILE.radius,
  ]);
  return { mesh: "sphere", model, color: COLORS.projectile };
}
