import { mat4 } from "gl-matrix";
import type { BattlefieldObstacle, Vec3 } from "../game/types";
import type { SceneObject } from "../rendering/types";
import type { Color } from "../vendor/ff/ff";

export function createObstacles(
  wood: WebGLTexture,
  stone: WebGLTexture,
  obstacles: readonly BattlefieldObstacle[],
  metal: WebGLTexture = stone,
): SceneObject[] {
  const objects: SceneObject[] = [];
  function box(
    position: Vec3,
    size: Vec3,
    color: Color,
    texture: WebGLTexture,
  ): void {
    const model = mat4.fromTranslation(mat4.create(), position);
    mat4.scale(model, model, size);
    objects.push({ mesh: "box", model, color, texture });
  }
  for (const o of obstacles) {
    if (o.kind === "air") {
      // Wide reconnaissance quadcopter with a separately animated hover. All parts are
      // sized relative to the original elevated AABB; physics stays unchanged.
      const y = o.baseY ?? 0;
      const w = o.width,
        d = o.depth,
        h = o.height;
      const steel: Color = [0.48, 0.59, 0.63];
      const dark: Color = [0.17, 0.2, 0.22];
      // Central fuselage and transverse spar linking the four rotors.
      box(
        [o.x, y + h * 0.37, o.z],
        [w * 0.42, h * 0.74, d * 0.8],
        steel,
        metal,
      );
      box([o.x, y + h * 0.55, o.z], [w, h * 0.26, d * 0.38], steel, metal);
      const radius = Math.min(d * 0.23, w * 0.11);
      for (const side of [-1, 1]) {
        const x = o.x + side * (w / 2 - radius);
        box(
          [x, y + h * 0.64, o.z],
          [radius * 1.6, h * 0.34, d * 0.88],
          dark,
          metal,
        );
        for (const fore of [-1, 1]) {
          const z = o.z + fore * d * 0.25;
          // The cylinder runs along local -Z: rotate it to point upward.
          const model = mat4.fromTranslation(mat4.create(), [
            x,
            y + h * 0.84,
            z,
          ]);
          mat4.rotateX(model, model, Math.PI / 2);
          mat4.scale(model, model, [radius, radius, h * 0.1]);
          objects.push({ mesh: "cylinder", model, color: dark });
          // Contrasting blade on the rotor disc; static for cached rendering.
          box(
            [x, y + h * 0.96, z],
            [radius * 1.8, h * 0.08, radius * 0.32],
            steel,
            metal,
          );
        }
      }
      // Forward sensor and a small, unlit identification lamp.
      box(
        [o.x, y + h * 0.29, o.z - d * 0.44],
        [w * 0.13, h * 0.28, d * 0.12],
        dark,
        metal,
      );
      const lamp = mat4.fromTranslation(mat4.create(), [
        o.x,
        y + h * 0.54,
        o.z - d * 0.44,
      ]);
      mat4.scale(lamp, lamp, [w * 0.08, h * 0.1, d * 0.12]);
      objects.push({
        mesh: "box",
        model: lamp,
        color: [1, 0.31, 0.12],
        unlit: true,
      });
    } else if (o.kind === "crate") {
      // Recessed core and timber bands: the outer dimensions match the collider.
      box(
        [o.x, o.height / 2, o.z],
        [o.width - 0.12, o.height - 0.12, o.depth - 0.12],
        [0.9, 0.81, 0.66],
        wood,
      );
      for (const y of [0.17, o.height - 0.17]) {
        box([o.x, y, o.z], [o.width, 0.34, o.depth], [0.48, 0.39, 0.27], wood);
      }
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          box(
            [
              o.x + sx * (o.width / 2 - 0.14),
              o.height / 2,
              o.z + sz * (o.depth / 2 - 0.14),
            ],
            [0.28, o.height - 0.68, 0.28],
            [0.52, 0.42, 0.29],
            wood,
          );
        }
    } else {
      box(
        [o.x, o.height / 2, o.z],
        [o.width, o.height, o.depth],
        [0.8, 0.82, 0.8],
        stone,
      );
    }
  }
  return objects;
}
