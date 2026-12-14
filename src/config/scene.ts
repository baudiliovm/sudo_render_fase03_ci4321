import type { Color } from "../vendor/ff/ff";

export const GROUND = {
  center: [0, 0, -35],
  size: [80, 1, 120],
} as const;

export const COLORS = {
  ground: [0.55, 0.3, 0.14],
  target: [0.95, 0.22, 0.065],
  body: [0.19, 0.22, 0.25],
  base: [0.13, 0.15, 0.18],
  turret: [0.24, 0.27, 0.3],
  barrel: [0.19, 0.22, 0.25],
  muzzle: [0.07, 0.08, 0.09],
  powerOff: [0.035, 0.19, 0.08],
  powerOn: [0.45, 1, 0.28],
  projectile: [0.015, 0.015, 0.02],
  enemyMarker: [0.83, 0.34, 0.28],
  allyMarker: [0.39, 0.72, 0.46],
} satisfies Record<string, Color>;

// Neutral metal is modulated by these material colors in FixedFunction.
export const TANK_COLORS = [
  [1, 1, 1], // original red/gray/black camouflage (default player skin)
  [0.58, 0.67, 0.39], // olive
  [0.83, 0.7, 0.48], // sand
  [0.43, 0.63, 0.82], // slate blue
  [0.68, 0.7, 0.72], // steel
] as const satisfies readonly Color[];

export const ALLY_TANK_COLORS = [0, 1] as const;
export const ENEMY_TANK_COLORS = [2, 3] as const;

export const TARGET_BASES = [
  { position: [-5, 4.983, -11.837], radius: 1.3 },
  { position: [0, 6.595, -22.895], radius: 1.3 },
  { position: [5, 8.623, -38.05], radius: 1.3 },
] as const;

// Mirrored commander displays, outside the formation and shooting lanes.
export const COMMANDERS = { x: 29.5, z: -82, clearance: 3.4 } as const;
