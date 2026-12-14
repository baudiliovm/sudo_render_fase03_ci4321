export const AIMING = {
  movementSpeed: 6,
  bodyTurnSpeed: Math.PI * 0.65,
  turretTurnSpeed: Math.PI * 0.75,
  initialElevation: 35,
  minElevation: 5,
  maxElevation: 90,
  elevationSpeed: 45,
} as const;

export const CHASSIS = {
  width: 3,
  length: 2.8,
} as const;

export const TURRET = { pivotHeight: 1.6, barrelLength: 2.45 } as const;

export const PROJECTILE = {
  radius: 0.18,
  gravity: 9.8,
  /** Initial speeds for power levels 1, 2 and 3 (world units per second). */
  speeds: [12, 17, 22],
} as const;
