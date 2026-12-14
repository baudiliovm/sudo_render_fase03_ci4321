import { mat4, type ReadonlyMat4 } from "gl-matrix";
import type { CameraMode, TankPose, Vec3 } from "../game/types";
import { getTankTransforms } from "./turret";

export type { CameraMode } from "../game/types";

export interface SceneCamera {
  mode: CameraMode;
  eye: Vec3;
  view: ReadonlyMat4;
  projection: ReadonlyMat4;
}

export function getCamera(
  pose: TankPose,
  aspect: number,
  mode: CameraMode,
): SceneCamera {
  const perspective = () =>
    mat4.perspective(mat4.create(), (Math.PI * 55) / 180, aspect, 0.1, 220);
  if (mode === "top") {
    const eye: Vec3 = [pose.x, pose.y + 65, pose.z];
    const halfHeight = 30;
    return {
      mode,
      eye,
      view: mat4.lookAt(
        mat4.create(),
        eye,
        [pose.x, pose.y, pose.z],
        [0, 0, -1],
      ),
      projection: mat4.ortho(
        mat4.create(),
        -halfHeight * aspect,
        halfHeight * aspect,
        -halfHeight,
        halfHeight,
        0.1,
        220,
      ),
    };
  }
  if (mode === "barrel") {
    const { muzzle } = getTankTransforms(pose);
    const direction: Vec3 = [-muzzle[8], -muzzle[9], -muzzle[10]];
    const eye: Vec3 = [
      muzzle[12] + direction[0] * 0.04,
      muzzle[13] + direction[1] * 0.04,
      muzzle[14] + direction[2] * 0.04,
    ];
    const target: Vec3 = [
      eye[0] + direction[0],
      eye[1] + direction[1],
      eye[2] + direction[2],
    ];
    // The barrel's local Y axis stays perpendicular to the view, even at 90 degrees.
    const up: Vec3 = [muzzle[4], muzzle[5], muzzle[6]];
    return {
      mode,
      eye,
      view: mat4.lookAt(mat4.create(), eye, target, up),
      projection: perspective(),
    };
  }
  const sin = Math.sin(pose.bodyYaw),
    cos = Math.cos(pose.bodyYaw);
  const eye: Vec3 = [pose.x + sin * 18, pose.y + 11, pose.z + cos * 18];
  const target: Vec3 = [pose.x - sin * 16, pose.y + 4, pose.z - cos * 16];
  return {
    mode,
    eye,
    view: mat4.lookAt(mat4.create(), eye, target, [0, 1, 0]),
    projection: perspective(),
  };
}
