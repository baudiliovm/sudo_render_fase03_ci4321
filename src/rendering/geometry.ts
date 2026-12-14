export interface MeshData {
  /** Interleaved position, normal and texture coordinates. */
  vertices: Float32Array;
  indices: Uint16Array;
}

export const VERTEX_SIZE = 8 * Float32Array.BYTES_PER_ELEMENT;

type Point = readonly [number, number, number];
type UV = readonly [number, number];
type QuadUVs = readonly [UV, UV, UV, UV];

const QUAD_UVS: QuadUVs = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

class MeshBuilder {
  private vertices: number[] = [];

  triangle(
    a: Point,
    b: Point,
    c: Point,
    outward: Point,
    uvA: UV,
    uvB: UV,
    uvC: UV,
  ): void {
    const u = b.map((value, i) => value - a[i]);
    const v = c.map((value, i) => value - a[i]);
    let normal = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const length = Math.hypot(...normal);
    if (length < 1e-10) return;
    if (normal.reduce((sum, value, i) => sum + value * outward[i], 0) < 0) {
      [b, c] = [c, b];
      [uvB, uvC] = [uvC, uvB];
      normal = normal.map((value) => -value);
    }
    normal = normal.map((value) => value / length);
    this.vertices.push(...a, ...normal, ...uvA);
    this.vertices.push(...b, ...normal, ...uvB);
    this.vertices.push(...c, ...normal, ...uvC);
  }

  quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    outward: Point,
    uv = QUAD_UVS,
  ): void {
    this.triangle(a, b, c, outward, uv[0], uv[1], uv[2]);
    this.triangle(a, c, d, outward, uv[0], uv[2], uv[3]);
  }

  build(): MeshData {
    const count = this.vertices.length / 8;
    if (count > 65536)
      throw new RangeError("Mesh exceeds the Uint16 index range.");
    return {
      vertices: new Float32Array(this.vertices),
      indices: Uint16Array.from({ length: count }, (_, i) => i),
    };
  }
}

/** Unit square on the XY plane, facing +Z. */
export function createQuad(): MeshData {
  const mesh = new MeshBuilder();
  mesh.quad(
    [-0.5, -0.5, 0],
    [0.5, -0.5, 0],
    [0.5, 0.5, 0],
    [-0.5, 0.5, 0],
    [0, 0, 1],
  );
  return mesh.build();
}

/** Unit square on the XZ plane, facing up. */
export function createPlane(): MeshData {
  const mesh = new MeshBuilder();
  mesh.quad(
    [-0.5, 0, -0.5],
    [0.5, 0, -0.5],
    [0.5, 0, 0.5],
    [-0.5, 0, 0.5],
    [0, 1, 0],
  );
  return mesh.build();
}

/** Unit box centered at the origin. Each face has its own normals. */
export function createBox(): MeshData {
  const mesh = new MeshBuilder();
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      const normal: [number, number, number] = [0, 0, 0];
      normal[axis] = sign;
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, v]) => {
        const point: [number, number, number] = [0, 0, 0];
        point[axis] = sign * 0.5;
        point[(axis + 1) % 3] = u * 0.5;
        point[(axis + 2) % 3] = v * 0.5;
        return point;
      });
      mesh.quad(corners[0], corners[1], corners[2], corners[3], normal);
    }
  }
  return mesh.build();
}

function checkSegments(value: number, minimum: number, maximum: number): void {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new RangeError(
      `Segments must be an integer between ${minimum} and ${maximum}.`,
    );
  }
}

/** Radius-one sphere with faceted lighting; no degenerate triangles at the poles. */
export function createSphere(slices = 20, stacks = 12): MeshData {
  checkSegments(slices, 3, 128);
  checkSegments(stacks, 2, 64);
  const mesh = new MeshBuilder();
  const point = (stack: number, slice: number): Point => {
    const latitude = -Math.PI / 2 + (Math.PI * stack) / stacks;
    const longitude = (2 * Math.PI * slice) / slices;
    return [
      Math.cos(latitude) * Math.cos(longitude),
      Math.sin(latitude),
      Math.cos(latitude) * Math.sin(longitude),
    ];
  };
  for (let j = 0; j < stacks; j++) {
    for (let i = 0; i < slices; i++) {
      const a = point(j, i),
        b = point(j, i + 1),
        c = point(j + 1, i + 1),
        d = point(j + 1, i);
      const outward = point(j + 0.5, i + 0.5);
      mesh.quad(a, b, c, d, outward, [
        [i / slices, j / stacks],
        [(i + 1) / slices, j / stacks],
        [(i + 1) / slices, (j + 1) / stacks],
        [i / slices, (j + 1) / stacks],
      ]);
    }
  }
  return mesh.build();
}

/** Low-poly tapered horn along +Y, contained in the centered unit box.
 * Three elliptical rings curve toward the tip; the last ring ends in a point. */
export function createHorn(): MeshData {
  const mesh = new MeshBuilder();
  const rings = [
    { y: -0.5, z: 0, rx: 0.46, rz: 0.45 },
    { y: -0.16, z: -0.03, rx: 0.35, rz: 0.32 },
    { y: 0.18, z: -0.12, rx: 0.18, rz: 0.19 },
  ];
  const tip: Point = [0, 0.5, -0.28];
  const segments = 8;
  const point = (ring: number, i: number): Point => {
    const { y, z, rx, rz } = rings[ring];
    const a = (i * 2 * Math.PI) / segments;
    return [rx * Math.cos(a), y, z + rz * Math.sin(a)];
  };
  for (let i = 0; i < segments; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / segments;
    const outward: Point = [Math.cos(a), 0, Math.sin(a)];
    for (let j = 0; j < rings.length - 1; j++) {
      mesh.quad(
        point(j, i),
        point(j, i + 1),
        point(j + 1, i + 1),
        point(j + 1, i),
        outward,
      );
    }
    const j = rings.length - 1;
    mesh.triangle(
      point(j, i),
      point(j, i + 1),
      tip,
      outward,
      [0, 0],
      [1, 0],
      [0.5, 1],
    );
    mesh.triangle(
      [0, -0.5, 0],
      point(0, i),
      point(0, i + 1),
      [0, -1, 0],
      [0.5, 0.5],
      [0, 0],
      [1, 0],
    );
  }
  return mesh.build();
}

/** Closed cylinder, radius one, from z=0 to z=-1. */
export function createCylinder(segments = 20): MeshData {
  checkSegments(segments, 3, 128);
  const mesh = new MeshBuilder();
  const capUV = ([x, y]: Point): UV => [(x + 1) / 2, (y + 1) / 2];
  for (let i = 0; i < segments; i++) {
    const a = (2 * Math.PI * i) / segments,
      b = (2 * Math.PI * (i + 1)) / segments;
    const p: Point = [Math.cos(a), Math.sin(a), 0],
      q: Point = [Math.cos(b), Math.sin(b), 0];
    const r: Point = [q[0], q[1], -1],
      s: Point = [p[0], p[1], -1];
    mesh.quad(
      p,
      q,
      r,
      s,
      [Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0],
      [
        [i / segments, 1],
        [(i + 1) / segments, 1],
        [(i + 1) / segments, 0],
        [i / segments, 0],
      ],
    );
    mesh.triangle([0, 0, 0], p, q, [0, 0, 1], [0.5, 0.5], capUV(p), capUV(q));
    mesh.triangle([0, 0, -1], r, s, [0, 0, -1], [0.5, 0.5], capUV(r), capUV(s));
  }
  return mesh.build();
}
