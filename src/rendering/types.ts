import type { ReadonlyMat3, ReadonlyMat4 } from "gl-matrix";
import type { Color } from "../vendor/ff/ff";

export type MeshName =
  | "plane"
  | "box"
  | "sphere"
  | "cylinder"
  | "quad"
  | "horn";

export interface SceneObject {
  mesh: MeshName;
  model: ReadonlyMat4;
  color: Color;
  unlit?: boolean;
  transparent?: boolean;
  sky?: boolean;
  texture?: WebGLTexture;
  textureMatrix?: ReadonlyMat3;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface SceneOverlay extends Viewport {
  objects: readonly SceneObject[];
}
