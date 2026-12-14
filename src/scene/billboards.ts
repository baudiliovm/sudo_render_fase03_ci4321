import { mat4 } from "gl-matrix";
import type { BushPlacement, Vec3 } from "../game/types";
import type { SceneObject } from "../rendering/types";

const BUSH_HEIGHT_RATIO = 42 / 53;

export function createBillboards(
  eye: Vec3,
  texture: WebGLTexture,
  bushes: readonly BushPlacement[],
): SceneObject[] {
  return bushes.map(({ x, z, width }) => {
    const height = width * BUSH_HEIGHT_RATIO;
    const yaw = Math.atan2(eye[0] - x, eye[2] - z);
    const model = mat4.fromTranslation(mat4.create(), [x, height / 2, z]);
    mat4.rotateY(model, model, yaw);
    mat4.scale(model, model, [width, height, 1]);
    return {
      mesh: "quad",
      model,
      color: [0.89, 0.95, 0.84],
      unlit: true,
      texture,
      transparent: true,
    };
  });
}
