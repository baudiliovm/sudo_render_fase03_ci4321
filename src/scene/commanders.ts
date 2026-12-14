import { mat4 } from "gl-matrix";
import { COMMANDERS } from "../config/scene";
import type { Vec3 } from "../game/types";
import type { SceneObject } from "../rendering/types";

function transform(position: Vec3, scale: Vec3): mat4 {
  const model = mat4.fromTranslation(mat4.create(), position);
  return mat4.scale(model, model, scale);
}

function createHornet(): SceneObject[] {
  const objects: SceneObject[] = [];
  const x = -COMMANDERS.x,
    z = COMMANDERS.z;
  const white = [0.97, 0.96, 0.92] as const;
  const black = [0.035, 0.026, 0.04] as const;
  const red = [0.78, 0.085, 0.14] as const;
  const ball = (
    position: Vec3,
    scale: Vec3,
    color: SceneObject["color"],
    tilt = 0,
  ) => {
    const model = mat4.fromTranslation(mat4.create(), position);
    mat4.rotateZ(model, model, tilt);
    mat4.scale(model, model, scale);
    objects.push({ mesh: "sphere", model, color });
  };
  objects.push({
    mesh: "box",
    model: transform([x, 0.12, z], [2.2, 0.24, 2.2]),
    color: [0.26, 0.19, 0.15],
  });
  // Dark legs and flared red cloak, with a white mask facing +Z (toward spawn).
  for (const side of [-1, 1])
    ball([x + side * 0.16, 0.36, z], [0.1, 0.19, 0.12], black);
  ball([x, 0.72, z], [0.51, 0.49, 0.37], red);
  ball([x, 0.99, z], [0.32, 0.24, 0.3], red);
  ball([x, 1.39, z], [0.5, 0.46, 0.43], white);
  for (const side of [-1, 1]) {
    // Tall, outward-curving horns: two overlapping tapered ellipsoids each.
    ball(
      [x + side * 0.31, 1.91, z - 0.035],
      [0.155, 0.5, 0.16],
      white,
      -side * 0.29,
    );
    ball(
      [x + side * 0.44, 2.24, z - 0.035],
      [0.095, 0.28, 0.105],
      white,
      -side * 0.4,
    );
    // Eyes project beyond the front of the ellipsoid, unlike the old buried cubes.
    ball(
      [x + side * 0.18, 1.39, z + 0.4],
      [0.115, 0.18, 0.063],
      black,
      side * 0.1,
    );
  }
  // A thin silver needle next to the cloak completes the silhouette.
  const needle = mat4.fromTranslation(mat4.create(), [
    x + 0.65,
    0.36,
    z + 0.12,
  ]);
  mat4.rotateZ(needle, needle, -0.2);
  mat4.rotateX(needle, needle, Math.PI / 2);
  mat4.scale(needle, needle, [0.035, 0.035, 1.62]);
  objects.push({ mesh: "cylinder", model: needle, color: [0.72, 0.75, 0.8] });
  return objects;
}

// An original low-poly homage to the yellow bird, facing the player (+Z).
function createChocobo(): SceneObject[] {
  const objects: SceneObject[] = [];
  const x = COMMANDERS.x,
    z = COMMANDERS.z;
  const gold = [0.98, 0.72, 0.09] as const;
  const yellow = [1, 0.86, 0.23] as const;
  const amber = [0.84, 0.43, 0.07] as const;
  const black = [0.045, 0.035, 0.045] as const;
  function ball(
    position: Vec3,
    scale: Vec3,
    color: SceneObject["color"],
    pitch = 0,
    roll = 0,
  ): void {
    const model = mat4.fromTranslation(mat4.create(), position);
    mat4.rotateX(model, model, pitch);
    mat4.rotateZ(model, model, roll);
    mat4.scale(model, model, scale);
    objects.push({ mesh: "sphere", model, color });
  }
  objects.push({
    mesh: "box",
    model: transform([x, 0.12, z], [2.2, 0.24, 2.2]),
    color: [0.26, 0.19, 0.15],
  });
  for (const side of [-1, 1]) {
    ball([x + side * 0.23, 0.53, z], [0.095, 0.32, 0.1], amber);
    ball([x + side * 0.23, 0.33, z + 0.19], [0.16, 0.09, 0.28], amber);
  }
  ball([x, 1.0, z - 0.15], [0.55, 0.47, 0.69], gold);
  ball([x, 1.42, z + 0.27], [0.27, 0.49, 0.29], yellow, 0.25);
  ball([x, 1.91, z + 0.34], [0.41, 0.4, 0.4], yellow);
  ball([x, 1.82, z + 0.73], [0.23, 0.13, 0.29], amber, -0.12);
  for (const side of [-1, 1]) {
    ball(
      [x + side * 0.45, 1.06, z - 0.17],
      [0.19, 0.29, 0.52],
      yellow,
      0.24,
      side * 0.24,
    );
    ball([x + side * 0.25, 1.99, z + 0.64], [0.085, 0.12, 0.07], black);
    ball(
      [x + side * 0.1, 2.3, z + 0.17],
      [0.11, 0.33, 0.13],
      gold,
      -0.45,
      -side * 0.2,
    );
    ball(
      [x + side * 0.16, 1.25, z - 0.76],
      [0.16, 0.41, 0.16],
      gold,
      -0.65,
      -side * 0.25,
    );
  }
  return objects;
}

// Grounded standards; the emblems are original geometric motifs, not game assets.
function createStandard(side: -1 | 1): SceneObject[] {
  const x = side * (COMMANDERS.x + 1.45),
    z = COMMANDERS.z - 0.28;
  const color =
    side === -1 ? ([0.66, 0.07, 0.13] as const) : ([0.1, 0.22, 0.46] as const);
  const emblem =
    side === -1 ? ([0.97, 0.95, 0.88] as const) : ([1, 0.8, 0.17] as const);
  const pole = mat4.fromTranslation(mat4.create(), [x, 0.12, z]);
  mat4.rotateX(pole, pole, Math.PI / 2);
  mat4.scale(pole, pole, [0.045, 0.045, 2.95]);
  const objects: SceneObject[] = [
    {
      mesh: "box",
      model: transform([x, 0.075, z], [0.42, 0.15, 0.42]),
      color: [0.25, 0.26, 0.28],
    },
    { mesh: "cylinder", model: pole, color: [0.58, 0.59, 0.63] },
    {
      mesh: "sphere",
      model: transform([x, 3.1, z], [0.09, 0.09, 0.09]),
      color: emblem,
    },
    {
      mesh: "box",
      model: transform([x - side * 0.49, 2.59, z], [0.98, 0.82, 0.055]),
      color,
    },
  ];
  const ex = x - side * 0.49;
  for (const face of [-1, 1]) {
    const ez = z + face * 0.034;
    if (side === -1) {
      // Pale mask silhouette and dark eye sockets.
      objects.push({
        mesh: "sphere",
        model: transform([ex, 2.59, ez], [0.23, 0.2, 0.035]),
        color: emblem,
      });
      for (const horn of [-1, 1]) {
        objects.push({
          mesh: "box",
          model: transform([ex + horn * 0.15, 2.79, ez], [0.085, 0.23, 0.055]),
          color: emblem,
        });
        objects.push({
          mesh: "sphere",
          model: transform(
            [ex + horn * 0.085, 2.59, ez + face * 0.03],
            [0.042, 0.07, 0.023],
          ),
          color: [0.04, 0.03, 0.04],
        });
      }
    } else {
      // Crystal-shaped yellow insignia.
      const model = mat4.fromTranslation(mat4.create(), [ex, 2.59, ez]);
      mat4.rotateZ(model, model, Math.PI / 4);
      mat4.scale(model, model, [0.34, 0.34, 0.055]);
      objects.push({ mesh: "box", model, color: emblem });
    }
  }
  return objects;
}

/** Static, decorative commanders. They do not change the shooting objectives. */
export function createCommanders(): SceneObject[] {
  return [
    ...createHornet(),
    ...createChocobo(),
    ...createStandard(-1),
    ...createStandard(1),
  ];
}
