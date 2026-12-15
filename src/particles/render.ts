import { mat4, vec3, type ReadonlyVec3 } from "gl-matrix";
import type { SceneObject } from "../rendering/types";
import type { SceneCamera } from "../scene/camera";
import type { createParticleSystem, ParticleSprite } from "./system";
import { interpolate } from "./easing";

export type ParticleTextures = Record<ParticleSprite, WebGLTexture>;

export function createBillboardTransform() {
  const toward = vec3.create();
  const right = vec3.create();
  const up = vec3.create();
  const cameraUp = vec3.create();

  return (
    out: mat4,
    position: ReadonlyVec3,
    camera: SceneCamera,
    width: number,
    height: number,
    angle: number,
  ): void => {
    const { eye, mode, view } = camera;
    vec3.subtract(toward, eye, position);
    // Orthographic rays are parallel. The view axis also handles a sprite at the eye.
    if (mode === "top" || vec3.squaredLength(toward) < 1e-10) {
      vec3.set(toward, view[2], view[6], view[10]);
    }
    vec3.normalize(toward, toward);
    vec3.set(cameraUp, view[1], view[5], view[9]);
    vec3.cross(right, cameraUp, toward);
    if (vec3.squaredLength(right) < 1e-10) {
      vec3.set(cameraUp, view[0], view[4], view[8]);
      vec3.cross(right, cameraUp, toward);
    }
    vec3.normalize(right, right);
    vec3.cross(up, toward, right);
    mat4.set(
      out,
      right[0], right[1], right[2], 0,
      up[0], up[1], up[2], 0,
      toward[0], toward[1], toward[2], 0,
      position[0], position[1], position[2], 1,
    );
    mat4.rotateZ(out, out, angle);
    vec3.set(right, width, height, 1);
    mat4.scale(out, out, right);
  };
}

interface ParticleQuad extends SceneObject {
  model: mat4;
  color: [number, number, number, number];
}

export function createParticleRenderer(textures: ParticleTextures) {
  const transform = createBillboardTransform();
  const cache: ParticleQuad[] = [];
  const visible: SceneObject[] = [];

  return (system: ReturnType<typeof createParticleSystem>, camera: SceneCamera) => {
    let count = 0;
    system.forEach(({ preset, age, lifetime, initialSize, position, angle }) => {
      let quad = cache[count];
      if (!quad) {
        quad = {
          mesh: "quad",
          model: mat4.create(),
          color: [1, 1, 1, 1],
          transparent: true,
          unlit: true,
        };
        cache[count] = quad;
      }
      const progress = age / lifetime;
      const size = initialSize * interpolate(1, preset.endScale, progress, preset.sizeEasing);
      transform(quad.model, position, camera, size, size * preset.aspect, preset.sprite === "rain" ? 0.10 : angle);
      quad.texture = textures[preset.sprite ?? preset.family];
      quad.color[0] = preset.color[0];
      quad.color[1] = preset.color[1];
      quad.color[2] = preset.color[2];
      quad.color[3] = interpolate(preset.color[3], 0, progress, preset.opacityEasing);
      if (preset.fadeIn) quad.color[3] *= Math.min(1, progress / preset.fadeIn);
      visible[count++] = quad;
    });
    visible.length = count;
    return visible;
  };
}
