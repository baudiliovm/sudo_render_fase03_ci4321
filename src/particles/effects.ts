import { GROUND } from "../config/scene";
import type { GameEvent, GameState, Vec3 } from "../game/types";
import { getTankTransforms } from "../scene/turret";
import { createParticleSystem, type ParticleFamily, type ParticlePreset } from "./system";

const SPARKS: ParticlePreset = {
  family: "sparks",
  lifetime: [0.32, 0.84],
  size: [0.22, 0.49],
  endScale: 0.36,
  aspect: 2.2,
  color: [1, 0.83, 0.48, 0.96],
  acceleration: [0, -12, 0],
  spin: [-7, 7],
};

function clampToGround(value: number, axis: 0 | 2): number {
  const center = GROUND.center[axis];
  const half = GROUND.size[axis] / 2 - 1;
  return Math.max(center - half, Math.min(center + half, value));
}

function demoPoint(state: GameState, height: number): Vec3 {
  if (state.cameraMode === "barrel") {
    const { muzzle } = getTankTransforms(state);
    return [
      clampToGround(muzzle[12] - 8 * muzzle[8], 0),
      Math.max(height, muzzle[13] - 8 * muzzle[9]),
      clampToGround(muzzle[14] - 8 * muzzle[10], 2),
    ];
  }
  // Use the chasis heading so the point stays in the chase camera's view.
  return [
    clampToGround(state.x - 9 * Math.sin(state.bodyYaw), 0),
    height,
    clampToGround(state.z - 9 * Math.cos(state.bodyYaw), 2),
  ];
}

export function createBattleEffects(random = Math.random) {
  const system = createParticleSystem(random);
  const between = (min: number, max: number) => min + (max - min) * random();

  function sparkBurst(point: Vec3): void {
    for (let i = 0; i < 36; i++) {
      const angle = between(0, 2 * Math.PI);
      const speed = between(2, 7);
      system.emit(SPARKS, {
        position: point,
        velocity: [Math.cos(angle) * speed, between(2, 7), Math.sin(angle) * speed],
      });
    }
  }

  return {
    system,

    onGameEvent(event: GameEvent): void {
      if (event.kind === "reset" || event.kind === "difficulty") system.clear();
      if (event.kind === "hit" || event.kind === "obstacle" || event.kind === "ground") {
        sparkBurst(event.point);
      }
    },

    demo(family: ParticleFamily, state: GameState): boolean {
      if (state.fall || family !== "sparks") return false;
      sparkBurst(demoPoint(state, 0.8));
      return true;
    },
  };
}
