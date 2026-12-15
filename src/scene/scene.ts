import { mat3, mat4, type ReadonlyVec3 } from "gl-matrix";
import { GROUND } from "../config/scene";
import { droneOffset } from "../game/drone-motion";
import { getTargetPosition } from "../game/targets";
import type {
  BattlefieldLayout,
  GameState,
  PropTankPlacement,
  TargetPlacement,
  Vec3,
} from "../game/types";
import type { WeatherVisual, WeatherMode } from "../particles/weather";
import type { SceneObject } from "../rendering/types";
import { createAmbientShots } from "./ambient";
import { createBillboards } from "./billboards";
import { createCommanders } from "./commanders";
import { createObstacles } from "./obstacles";
import { createProjectile } from "./projectile";
import { createTank } from "./turret";

export function transform(position: ReadonlyVec3, scale: ReadonlyVec3): mat4 {
  const model = mat4.fromTranslation(mat4.create(), position);
  return mat4.scale(model, model, scale);
}

export interface SceneTextures {
  bush: WebGLTexture;
  terrain: WebGLTexture;
  sky: WebGLTexture;
  sunset?: WebGLTexture;
  rainSky?: WebGLTexture;
  metal: WebGLTexture;
  camouflage: WebGLTexture;
  wood: WebGLTexture;
  stone: WebGLTexture;
}

function createTargetObjects(
  target: TargetPlacement,
  currentPosition: Vec3,
  metal: WebGLTexture,
): SceneObject[] {
  // The floating sphere is exactly the same shape as the hit volume.
  // Do not add decorative supports or discs outside the collision geometry.
  return [
    {
      mesh: "sphere",
      model: transform(currentPosition, [
        target.radius,
        target.radius,
        target.radius,
      ]),
      color: [0.94, 0.83, 0.36],
      texture: metal,
    },
  ];
}

function createParkedTankObjects(
  props: readonly PropTankPlacement[],
  metal: WebGLTexture,
): SceneObject[] {
  const objects: SceneObject[] = [];
  for (const pose of props) {
    objects.push(
      ...createTank(
        {
          x: pose.x,
          y: pose.y ?? 0,
          z: pose.z,
          bodyYaw: pose.bodyYaw,
          turretYaw: pose.turretYaw,
          elevation: pose.elevation,
        },
        1,
        pose.colorIndex,
        metal,
        { showPowerBars: false, faction: pose.x < 0 ? "void" : "magitek" },
      ),
    );
  }
  return objects;
}

// Static objects are rebuilt only when the generated layout or textures change.
let cachedLayout: BattlefieldLayout | undefined;
let cachedTextures: SceneTextures | undefined;
let cachedObjects: SceneObject[] = [];
let cachedDrones: {
  index: number;
  parts: { object: SceneObject; model: mat4; base: Vec3 }[];
}[] = [];
function staticObjects(
  layout: BattlefieldLayout,
  textures: SceneTextures,
): readonly SceneObject[] {
  if (cachedLayout !== layout || cachedTextures !== textures) {
    cachedLayout = layout;
    cachedTextures = textures;
    cachedObjects = [
      ...createParkedTankObjects(layout.parkedTanks, textures.metal),
      ...createCommanders(),
      ...createObstacles(
        textures.wood,
        textures.stone,
        layout.obstacles.filter((o) => o.kind !== "air"),
        textures.metal,
      ),
    ];
    cachedDrones = [];
    layout.obstacles.forEach((o, index) => {
      if (o.kind !== "air") return;
      const parts = createObstacles(
        textures.wood,
        textures.stone,
        [o],
        textures.metal,
      ).map((object) => {
        const model = mat4.clone(object.model);
        return {
          object: { ...object, model },
          model,
          base: [model[12], model[13], model[14]] as Vec3,
        };
      });
      cachedDrones.push({ index, parts });
    });
  }
  return cachedObjects;
}

export function createScene(
  state: GameState,
  eye: Vec3,
  textures: SceneTextures,
  climate?: WeatherVisual,
): SceneObject[] {
  const skyTexture = (mode: WeatherMode) => mode === "sunset" ? textures.sunset ?? textures.sky : mode === "rain" ? textures.rainSky ?? textures.sky : textures.sky;
  const objects: SceneObject[] = [
    {
      mesh: "sphere",
      model: transform(eye, [150, 150, 150]),
      color: [1, 1, 1],
      texture: skyTexture(climate?.mix === 1 ? climate.to : climate?.from ?? "clear"),
      unlit: true,
      sky: true,
    },
    {
      mesh: "plane",
      model: transform(GROUND.center, GROUND.size),
      color: [0.93, 0.91, 0.82],
      texture: textures.terrain,
      textureMatrix: mat3.fromScaling(mat3.create(), [20, 30]),
    },
    {
      mesh: "box",
      model: transform(
        [GROUND.center[0], -1.51, GROUND.center[2]],
        [GROUND.size[0], 3, GROUND.size[2]],
      ),
      color: [0.53, 0.43, 0.32],
      texture: textures.stone,
    },
  ];

  if (climate && climate.from !== climate.to && climate.mix > 0 && climate.mix < 1) {
    objects.splice(1, 0, { ...objects[0], texture: skyTexture(climate.to), color: [1, 1, 1, climate.mix], transparent: true });
  }
  objects.push(...staticObjects(state.layout, textures));
  // Update only the translation column of each cached drone matrix.
  for (const drone of cachedDrones) {
    const offset = droneOffset(
      drone.index,
      state.layout.seed,
      state.ambientTime,
    );
    for (const { object, model, base } of drone.parts) {
      model[12] = base[0] + offset[0];
      model[13] = base[1] + offset[1];
      model[14] = base[2] + offset[2];
      objects.push(object);
    }
  }
  objects.push(...createAmbientShots(state.layout, state.ambientTime));

  for (const [index, target] of state.layout.targets.entries()) {
    if (state.hitTargets[index]) continue;
    const position = getTargetPosition(
      index,
      state.difficulty,
      state.targetTime,
      state.layout.targets,
      state.layout.seed,
    );
    objects.push(...createTargetObjects(target, position, textures.metal));
  }

  objects.push(
    ...createTank(state, state.powerLevel, state.colorIndex, textures.metal, {
      camouflage: textures.camouflage,
    }),
  );
  // Hide the loaded sphere in first person so it does not obstruct the sight.
  // The actual in-flight projectile remains visible.
  if (state.cameraMode !== "barrel" || state.projectile !== null)
    objects.push(createProjectile(state, state.projectile));
  objects.push(...createBillboards(eye, textures.bush, state.layout.bushes));
  return objects;
}
