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

const SMOKE: ParticlePreset = {
  family: "smoke",
  lifetime: [2.3, 3.6],
  size: [0.8, 1.45],
  endScale: 3.2,
  aspect: 1,
  color: [0.43, 0.47, 0.53, 0.63],
  acceleration: [0.13, 0.06, -0.03],
  spin: [-0.52, 0.52],
};
const SMOKE_INTERVAL = 1 / 9;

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
  // Use the chassis heading so the point stays in the chase camera's view.
  return [
    clampToGround(state.x - 9 * Math.sin(state.bodyYaw), 0),
    height,
    clampToGround(state.z - 9 * Math.cos(state.bodyYaw), 2),
  ];
}

export function createBattleEffects(random = Math.random) {
  const system = createParticleSystem(random);
  const between = (min: number, max: number) => min + (max - min) * random();
  let smokeClock = 0;
  let demoSmoke: Vec3 | undefined;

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

  function smokePuff(point: Vec3): void {
    system.emit(SMOKE, {
      position: [point[0] + between(-0.21, 0.21), point[1], point[2] + between(-0.21, 0.21)],
      velocity: [between(-0.24, 0.32), between(0.85, 1.48), between(-0.19, 0.21)],
    });
  }

  return {
    system,

    update(dt: number, state: GameState): boolean {
      return system.advance(dt, (step) => {
        smokeClock += step;
        if (smokeClock + 1e-10 < SMOKE_INTERVAL) return;
        smokeClock -= SMOKE_INTERVAL;
        const parked = state.layout.parkedTanks[0];
        if (parked) smokePuff([parked.x + 0.4, 1.28, parked.z + 0.65]);
        if (demoSmoke) smokePuff(demoSmoke);
      });
    },

    onGameEvent(event: GameEvent): void {
      if (event.kind === "reset" || event.kind === "difficulty") {
        system.clear();
        smokeClock = 0;
        demoSmoke = undefined;
      }
      if (event.kind === "hit" || event.kind === "obstacle" || event.kind === "ground") {
        sparkBurst(event.point);
      }
    },

    demo(family: ParticleFamily, state: GameState): boolean {
      if (state.fall) return false;
      if (family === "sparks") sparkBurst(demoPoint(state, 0.8));
      else if (family === "smoke") {
        if (demoSmoke) demoSmoke = undefined;
        else {
          const [x, y, z] = demoPoint(state, 0.2);
          demoSmoke = [x + 1.6 * Math.cos(state.bodyYaw), Math.max(0.2, y - 1.1), z - 1.6 * Math.sin(state.bodyYaw)];
          smokePuff(demoSmoke);
        }
      } else return false;
      return true;
    },
  };
}
