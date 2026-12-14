import { mat4, type ReadonlyMat4, type ReadonlyVec3 } from "gl-matrix";
import { CHASSIS, TURRET } from "../config/gameplay";
import { COLORS, TANK_COLORS } from "../config/scene";
import type { PowerLevel, TankPose } from "../game/types";
import type { MeshName, SceneObject } from "../rendering/types";
import type { Color } from "../vendor/ff/ff";

export { TURRET } from "../config/gameplay";

export function getTankTransforms(pose: TankPose) {
  const body = mat4.fromTranslation(mat4.create(), [pose.x, pose.y, pose.z]);
  mat4.rotateY(body, body, pose.bodyYaw);
  const turret = mat4.translate(mat4.create(), body, [
    0,
    TURRET.pivotHeight,
    0,
  ]);
  mat4.rotateY(turret, turret, pose.turretYaw);
  const barrel = mat4.rotateX(
    mat4.create(),
    turret,
    (pose.elevation * Math.PI) / 180,
  );
  const muzzle = mat4.translate(mat4.create(), barrel, [
    0,
    0,
    -TURRET.barrelLength,
  ]);
  return { body, turret, barrel, muzzle };
}

interface TankVisualOptions {
  showPowerBars?: boolean;
  faction?: "void" | "magitek";
  camouflage?: WebGLTexture;
}

export function createTank(
  pose: TankPose,
  powerLevel: PowerLevel,
  colorIndex: number,
  metal: WebGLTexture,
  options: TankVisualOptions = {},
): SceneObject[] {
  const { body, turret, barrel } = getTankTransforms(pose);
  const objects: SceneObject[] = [];
  const faction = options.faction;
  const alternate = colorIndex % 2 !== 0;
  const paint: Color =
    faction === "void"
      ? alternate
        ? [0.22, 0.08, 0.14]
        : [0.1, 0.12, 0.16]
      : faction === "magitek"
        ? alternate
          ? [0.52, 0.36, 0.17]
          : [0.72, 0.56, 0.24]
        : TANK_COLORS[colorIndex % TANK_COLORS.length];
  const showPowerBars = options.showPowerBars ?? true;
  // The first player skin is the original red/gray/black camouflage.
  // Other selections retain the neutral metal texture and color modulation.
  const armorTexture =
    !faction && colorIndex % TANK_COLORS.length === 0
      ? (options.camouflage ?? metal)
      : metal;
  const part = (
    mesh: MeshName,
    parent: ReadonlyMat4,
    position: ReadonlyVec3,
    scale: ReadonlyVec3,
    color: Color,
    unlit = false,
    texture?: WebGLTexture,
    roll = 0,
  ) => {
    const model = mat4.translate(mat4.create(), parent, position);
    if (roll !== 0) mat4.rotateZ(model, model, roll);
    mat4.scale(model, model, scale);
    objects.push({ mesh, model, color, unlit, texture });
  };

  part("box", body, [0, 0.14, 0], [2.58, 0.28, 2.62], COLORS.base);
  for (const side of [-1, 1]) {
    const trackWidth = 0.46;
    const trackX = (side * (CHASSIS.width - trackWidth)) / 2;
    part(
      "box",
      body,
      [trackX, 0.28, 0],
      [trackWidth, 0.56, CHASSIS.length],
      COLORS.base,
    );
  }
  part(
    "box",
    body,
    [0, 0.755, 0],
    [2.65, 0.95, 2.45],
    paint,
    false,
    armorTexture,
  );
  part("box", body, [0, 1.25, 0], [2.8, 0.14, 2.6], paint, false, armorTexture);

  const ivory: Color = [0.98, 0.97, 0.94];
  // The entire upper armor of the Void faction reads as a pale mask.
  part(
    "box",
    turret,
    [0, -0.12, 0.16],
    [1.7, 0.45, 1.57],
    faction === "void" ? ivory : paint,
    false,
    faction === "void" ? undefined : armorTexture,
  );
  if (faction === "void") {
    const dark: Color = [0.025, 0.025, 0.04];
    const crimson: Color = [0.75, 0.07, 0.15];
    // A fuller mask and tapered, curved horns define the Void silhouette.
    // Eyes sit on the exposed front surface, away from the central barrel.
    part("sphere", turret, [0, 0.025, -0.12], [0.79, 0.43, 0.77], ivory);
    for (const side of [-1, 1]) {
      part(
        "horn",
        turret,
        [side * 0.54, 0.54, -0.22],
        [0.42, 0.95, 0.44],
        ivory,
        false,
        undefined,
        -side * 0.28,
      );
      part(
        "sphere",
        turret,
        [side * 0.42, 0.12, -0.78],
        [0.16, 0.19, 0.12],
        dark,
        true,
      );
      part(
        "box",
        body,
        [side * 1.12, 1.03, -0.88],
        [0.37, 0.34, 0.65],
        crimson,
        false,
        metal,
      );
    }
  } else if (faction === "magitek") {
    const bronze: Color = [0.49, 0.32, 0.14];
    const gold: Color = [0.95, 0.77, 0.32];
    const crystal: Color = [0.24, 0.88, 0.98];
    part("box", turret, [0, 0.06, 0], [1.46, 0.68, 1.34], bronze, false, metal);
    part("box", turret, [0, 0.43, 0.12], [1.12, 0.2, 1.07], gold, false, metal);
    for (const side of [-1, 1]) {
      part(
        "box",
        turret,
        [side * 0.42, 0.06, -0.68],
        [0.23, 0.23, 0.1],
        crystal,
        true,
        undefined,
        Math.PI / 4,
      );
      part(
        "box",
        body,
        [side * 1.12, 1.03, -0.88],
        [0.37, 0.34, 0.65],
        gold,
        false,
        metal,
      );
    }
  } else {
    part(
      "sphere",
      turret,
      [0, 0, 0],
      [0.72, 0.57, 0.72],
      paint,
      false,
      armorTexture,
    );
  }
  part(
    "cylinder",
    barrel,
    [0, 0, -0.25],
    [0.18, 0.18, 2.2],
    paint,
    false,
    armorTexture,
  );
  part("cylinder", barrel, [0, 0, -0.3], [0.26, 0.26, 0.55], COLORS.base);
  part("cylinder", barrel, [0, 0, -2.25], [0.24, 0.24, 0.2], COLORS.turret);
  part("cylinder", barrel, [0, 0, -2.45], [0.165, 0.165, 0.002], COLORS.muzzle);

  part("box", body, [0, 0.74, 1.25], [1.65, 0.86, 0.04], COLORS.base);
  if (showPowerBars) {
    for (let i = 0; i < 3; i++) {
      part(
        "box",
        body,
        [0, 0.47 + i * 0.27, 1.29],
        [1.3, 0.14, 0.035],
        i < powerLevel ? COLORS.powerOn : COLORS.powerOff,
        true,
      );
    }
  }
  return objects;
}
