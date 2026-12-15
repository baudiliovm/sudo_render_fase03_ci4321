export type Vec3 = readonly [number, number, number];

export interface TankPose {
  x: number;
  z: number;
  y: number;
  /** Body orientation and relative turret orientation, in radians. */
  bodyYaw: number;
  turretYaw: number;
  /** Elevation in degrees, measured from the ground. */
  elevation: number;
}

export type CameraMode = "chase" | "top" | "barrel";

export type PowerLevel = 1 | 2 | 3;
export type Difficulty = "normal" | "hard" | "extreme";
export type ObstacleKind = "crate" | "wall" | "air";

export interface AimingInput {
  drive: number;
  bodyTurn: number;
  turretTurn: number;
  elevation: number;
  powerLevel?: PowerLevel;
  fire: boolean;
  reset: boolean;
  difficulty?: Difficulty;
  cycleCamera?: boolean;
  cycleColor?: boolean;
}

export interface ActiveProjectile {
  /** Position of the projectile when it leaves the barrel. */
  origin: Vec3;
  /** Initial velocity in world coordinates. */
  velocity: Vec3;
  elapsed: number;
}

export interface BattlefieldObstacle {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  kind: ObstacleKind;
  /** Height of the bottom face, zero for ground obstacles. */
  baseY?: number;
}

export interface BushPlacement {
  x: number;
  z: number;
  width: number;
}

export interface PropTankPlacement {
  x: number;
  z: number;
  y?: number;
  bodyYaw: number;
  turretYaw: number;
  elevation: number;
  colorIndex: number;
}

export interface TargetPlacement {
  position: Vec3;
  radius: number;
}

export interface BattlefieldLayout {
  seed: number;
  obstacles: BattlefieldObstacle[];
  bushes: BushPlacement[];
  parkedTanks: PropTankPlacement[];
  targets: TargetPlacement[];
}

export interface GameState extends TankPose {
  cameraMode: CameraMode;
  colorIndex: number;
  fall: { elapsed: number; vx: number; vz: number } | null;
  powerLevel: PowerLevel;
  projectile: ActiveProjectile | null;
  hitTargets: boolean[];
  shotsFired: number;
  difficulty: Difficulty;
  targetTime: number;
  ambientTime: number;
  layout: BattlefieldLayout;
}

type ImpactEvent = { point: Vec3; flightTime: number } & (
  | { kind: "hit"; index: number; hits: number; total: number }
  | { kind: "ground" }
  | { kind: "obstacle"; index: number }
);

export type GameEvent =
  | { kind: "fire"; power: PowerLevel; shots: number; projectile: Readonly<ActiveProjectile> }
  | ImpactEvent
  | { kind: "won"; shots: number }
  | { kind: "reset"; seed: number }
  | { kind: "difficulty"; difficulty: Difficulty; seed: number };
