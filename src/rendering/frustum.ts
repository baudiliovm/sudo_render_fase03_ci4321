import type { SceneObject } from "./types";

type Plane = readonly [number, number, number, number];

/** Clip-space inequalities: -w <= x,y,z <= w. Column-major matrix. */
export function extractFrustum(m: ArrayLike<number>): Plane[] {
  const planes: Plane[] = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      planes.push([
        m[3] + sign * m[axis],
        m[7] + sign * m[4 + axis],
        m[11] + sign * m[8 + axis],
        m[15] + sign * m[12 + axis],
      ]);
    }
  }
  return planes;
}

/** Conservative test of the transformed local bounding box against each plane.
 * The sphere and cylinder have radius 1, not 0.5; the cylinder extends along -Z.
 * A plane or quad is flat. No perspective division or normalized planes needed. */
export function visibleInFrustum(
  object: SceneObject,
  planes: readonly Plane[],
): boolean {
  if (object.sky) return true;
  const m = object.model;
  const radial = object.mesh === "sphere" || object.mesh === "cylinder";
  const hx = radial ? 1 : 0.5;
  const hy = object.mesh === "plane" ? 0 : radial ? 1 : 0.5;
  const hz = object.mesh === "quad" ? 0 : object.mesh === "sphere" ? 1 : 0.5;
  const localZ = object.mesh === "cylinder" ? -0.5 : 0;
  const x = m[12] + localZ * m[8];
  const y = m[13] + localZ * m[9];
  const z = m[14] + localZ * m[10];
  for (const [a, b, c, d] of planes) {
    const extent =
      hx * Math.abs(a * m[0] + b * m[1] + c * m[2]) +
      hy * Math.abs(a * m[4] + b * m[5] + c * m[6]) +
      hz * Math.abs(a * m[8] + b * m[9] + c * m[10]);
    if (a * x + b * y + c * z + d + extent < -1e-5) return false;
  }
  return true;
}
