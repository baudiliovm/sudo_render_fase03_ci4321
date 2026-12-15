import { GROUND } from "../config/scene";
import { projectilePosition } from "../game/physics";
import type { ActiveProjectile, GameEvent, GameState, Vec3 } from "../game/types";
import { getTankTransforms } from "../scene/turret";
import { forEachAmbientImpact } from "../scene/ambient";
import { createParticleSystem, type ParticleFamily, type ParticlePreset } from "./system";
import type { KinematicSteering } from "./steering";
import { createWeather } from "./weather";
import { createFactionEffects } from "./faction-effects";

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

const TARGET_GOLD: ParticlePreset = {
  ...SPARKS,
  lifetime: [0.55, 1.1],
  size: [0.38, 0.76],
  color: [1, 0.78, 0.17, 1],
  acceleration: [0, -6, 0],
  drag: 1.1,
};
const TARGET_WHITE: ParticlePreset = {
  ...TARGET_GOLD,
  color: [1, 1, 0.86, 1],
};

// The longer-lived gold motes expand from the same contact as the sparks.
const TARGET_MOTE: ParticlePreset = {
  ...TARGET_GOLD,
  lifetime: [0.85, 1.35],
  size: [0.32, 0.58],
  endScale: 0.2,
  aspect: 1,
  opacityEasing: "sine-in-out",
  color: [1, 0.88, 0.38, 1],
  acceleration: [0, -1.3, 0],
  drag: 2.2,
};

// Stationary spherical billboards grow into a visible hit-confirmation wave.
// The normal collision burst never uses these sprites.
const TARGET_WAVE: ParticlePreset = {
  ...TARGET_GOLD,
  sprite: "ring",
  lifetime: [1.05, 1.05],
  size: [0.95, 0.95],
  endScale: 8.4,
  sizeEasing: "quad-out",
  opacityEasing: "sine-in-out",
  aspect: 1,
  color: [1, 0.73, 0.16, 0.98],
  acceleration: [0, 0, 0],
  spin: [0, 0],
};
const TARGET_INNER_WAVE: ParticlePreset = {
  ...TARGET_WAVE,
  lifetime: [0.78, 0.78],
  size: [0.65, 0.65],
  endScale: 7.0,
  color: [1, 0.96, 0.65, 0.96],
};
const TARGET_FLASH: ParticlePreset = {
  ...TARGET_WAVE,
  sprite: "trail",
  lifetime: [0.26, 0.26],
  size: [2.7, 2.7],
  endScale: 0.35,
  color: [1, 0.95, 0.65, 1],
};

const SMOKE: ParticlePreset = {
  family: "smoke",
  lifetime: [2.3, 3.6],
  size: [0.8, 1.45],
  endScale: 3.2,
  sizeEasing: "quad-out",
  opacityEasing: "sine-in-out",
  aspect: 1,
  color: [0.43, 0.47, 0.53, 0.63],
  acceleration: [0.13, 0.06, -0.03],
  spin: [-0.52, 0.52],
};
const SMOKE_INTERVAL = 1 / 9;
const IMPACT_SMOKE_INTERVAL = 1 / 12;
const IMPACT_SMOKE_DURATION = 1.25;

const TRAIL: ParticlePreset = {
  family: "trail",
  lifetime: [0.41, 0.62],
  size: [0.48, 0.7],
  endScale: 1.65,
  opacityEasing: "sine-in-out",
  aspect: 1,
  color: [0.35, 0.74, 1, 0.88],
  acceleration: [0, 0, 0],
  spin: [0, 0],
};
const TRAIL_HZ = 72;
const DEMO_FLIGHT = 0.56;

const SWARM: ParticlePreset = {
  family: "swarm",
  lifetime: [2.7, 4.8],
  size: [0.38, 0.65],
  endScale: 0.63,
  sizeEasing: "sine-in-out",
  aspect: 1,
  color: [0.91, 0.48, 1, 0.98],
  acceleration: [0, 0, 0],
  spin: [-1.5, 1.5],
};

const SWARM_CORE: ParticlePreset = {
  ...SWARM,
  lifetime: [4.8, 4.8],
  size: [1.45, 1.45],
  color: [1, 0.83, 1, 0.92],
};

const SEEK: ParticlePreset = {
  ...SWARM,
  lifetime: [2.2, 2.6],
  size: [0.3, 0.48],
  color: [0.39, 0.84, 1, 0.98],
};
const ARRIVE: ParticlePreset = {
  ...SEEK,
  color: [1, 0.8, 0.26, 0.98],
};
const STEERING_CORE: ParticlePreset = {
  ...SWARM_CORE,
  lifetime: [1.7, 1.7],
  size: [0.95, 0.95],
  endScale: 0.28,
  color: [1, 1, 0.83, 0.96],
};

interface Trail {
  projectile: Readonly<ActiveProjectile>;
  nextSample: number;
}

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

export function createBattleEffects(random = Math.random, weatherSeed = 0) {
  const system = createParticleSystem(random);
  const factions = createFactionEffects(system, random);
  const weather = createWeather(system, random, weatherSeed);
  const between = (min: number, max: number) => min + (max - min) * random();
  let smokeClock = 0;
  let ambientClock = 0;
  const tankSmoke = new Map<number, { point: Vec3; next: number; end: number }>();
  let demoSmoke: Vec3 | undefined;
  let projectileTrail: Trail | undefined;
  let demoTrail: Trail | undefined;
  let demoFlightTime = 0;

  function sparkBurst(point: Vec3, count = 36): void {
    for (let i = 0; i < count; i++) {
      const angle = between(0, 2 * Math.PI);
      const speed = between(2, 7);
      system.emit(SPARKS, {
        position: point,
        velocity: [Math.cos(angle) * speed, between(2, 7), Math.sin(angle) * speed],
      });
    }
  }

  function targetBurst(point: Vec3): void {
    // Allocate the distinctive wave first, then the smaller radial burst.
    const stationary = { position: point, velocity: [0, 0, 0] as Vec3 };
    system.emit(TARGET_WAVE, stationary);
    system.emit(TARGET_INNER_WAVE, stationary);
    system.emit(TARGET_FLASH, stationary);
    for (let i = 0; i < 36; i++) {
      const mote = i >= 24;
      const azimuth = between(0, 2 * Math.PI);
      const vertical = between(-0.75, 0.95);
      const horizontal = Math.sqrt(1 - vertical * vertical);
      const speed = mote ? between(4.8, 8.5) : between(5.5, 10.5);
      system.emit(mote ? TARGET_MOTE : (i % 3 === 0 ? TARGET_WHITE : TARGET_GOLD), {
        position: point,
        velocity: [Math.cos(azimuth) * horizontal * speed, vertical * speed,
          Math.sin(azimuth) * horizontal * speed],
      });
    }
  }

  function smokePuff(point: Vec3): void {
    system.emit(SMOKE, {
      position: [point[0] + between(-0.21, 0.21), point[1], point[2] + between(-0.21, 0.21)],
      velocity: [between(-0.24, 0.32), between(0.85, 1.48), between(-0.19, 0.21)],
    });
  }

  function sampleTrail(trail: Trail, until: number): void {
    let time = trail.nextSample / TRAIL_HZ;
    while (time <= until + 1e-10) {
      system.emit(TRAIL, {
        position: projectilePosition(trail.projectile, Math.min(time, until)),
        velocity: [0, 0, 0],
        initialAge: Math.max(0, until - time),
      });
      time = ++trail.nextSample / TRAIL_HZ;
    }
  }

  function startDemoTrail(state: GameState): void {
    const [x, y, z] = demoPoint(state, 1.6);
    const heading = state.bodyYaw + (state.cameraMode === "barrel" ? state.turretYaw : 0);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    demoTrail = {
      projectile: {
        origin: [x - 2.4 * rightX, y, z - 2.4 * rightZ],
        velocity: [9 * rightX, 4.6, 9 * rightZ],
        elapsed: 0,
      },
      nextSample: 0,
    };
    demoFlightTime = 0;
    sampleTrail(demoTrail, 0);
  }

  function summonSwarm(center: Vec3): void {
    system.emit(SWARM_CORE, { position: center, velocity: [0, 0, 0] });
    for (let i = 0; i < 38; i++) {
      const angle = between(0, 2 * Math.PI);
      const radius = between(0.55, 2.7);
      system.emit(SWARM, {
        position: [
          center[0] + radius * Math.cos(angle),
          center[1] + between(-0.75, 0.95),
          center[2] + radius * Math.sin(angle),
        ],
        velocity: [0, between(-0.13, 0.27), 0],
        orbit: { center, radiansPerSecond: between(1.25, 2.6) },
      });
    }
  }

  function summonSteering(center: Vec3, kind: KinematicSteering["kind"], count: number): void {
    const preset = kind === "seek" ? SEEK : ARRIVE;
    const steering: KinematicSteering = { kind, target: center, maxSpeed: 3.2, timeToTarget: 0.65 };
    system.emit(STEERING_CORE, { position: center, velocity: [0, 0, 0] });
    for (let i = 0; i < count; i++) {
      const angle = between(0, 2 * Math.PI);
      const radius = between(1.2, 2.7);
      system.emit(preset, {
        position: [center[0] + Math.cos(angle) * radius, center[1] + between(-0.65, 0.85), center[2] + Math.sin(angle) * radius],
        velocity: [0, 0, 0],
        steering,
      });
    }
  }

  function demoSteering(state: GameState): void {
    const [x, y, z] = demoPoint(state, 2.3);
    const heading = state.bodyYaw + (state.cameraMode === "barrel" ? state.turretYaw : 0);
    const rx = 2.8 * Math.cos(heading);
    const rz = -2.8 * Math.sin(heading);
    summonSteering([clampToGround(x - rx, 0), y, clampToGround(z - rz, 2)], "seek", 20);
    summonSteering([clampToGround(x + rx, 0), y, clampToGround(z + rz, 2)], "arrive", 20);
  }

  return {
    system,
    weatherVisual: weather.visual,

    update(dt: number, state: GameState): boolean {
      return system.advance(dt, (step) => {
        if (demoTrail) {
          demoFlightTime += step;
          sampleTrail(demoTrail, Math.min(demoFlightTime, DEMO_FLIGHT));
          if (demoFlightTime >= DEMO_FLIGHT) demoTrail = undefined;
        }
        // Use the fixed-step clock rather than frame count. It is reset together
        // with the scene's ambient clock, so impacts agree with the visual shots.
        const previous = ambientClock;
        ambientClock += step;
        factions.step(state);
        weather.step(state, step);
        forEachAmbientImpact(state.layout, previous, ambientClock, (index, point, time) => {
          sparkBurst(point, 18);
          const source: Vec3 = [point[0], point[1] + 0.45, point[2]];
          for (let i = 0; i < 3; i++) smokePuff(source);
          tankSmoke.set(index, {
            point: source,
            next: time + IMPACT_SMOKE_INTERVAL,
            end: time + IMPACT_SMOKE_DURATION,
          });
        });
        for (const [index, emitter] of tankSmoke) {
          while (emitter.next <= ambientClock && emitter.next < emitter.end) {
            smokePuff(emitter.point);
            emitter.next += IMPACT_SMOKE_INTERVAL;
          }
          if (ambientClock >= emitter.end) tankSmoke.delete(index);
        }
        smokeClock += step;
        if (smokeClock + 1e-10 >= SMOKE_INTERVAL) {
          smokeClock -= SMOKE_INTERVAL;
          if (demoSmoke) smokePuff(demoSmoke);
        }
      });
    },

    syncProjectile(): void {
      if (projectileTrail) sampleTrail(projectileTrail, projectileTrail.projectile.elapsed);
    },

    onGameEvent(event: GameEvent): void {
      if (event.kind === "reset" || event.kind === "difficulty") {
        system.clear();
        factions.reset();
        weather.reset();
        smokeClock = 0;
        ambientClock = 0;
        tankSmoke.clear();
        demoSmoke = undefined;
        projectileTrail = undefined;
        demoTrail = undefined;
      }
      if (event.kind === "fire") projectileTrail = { projectile: event.projectile, nextSample: 0 };
      if (event.kind === "hit" || event.kind === "obstacle" || event.kind === "ground") {
        if (projectileTrail) sampleTrail(projectileTrail, event.flightTime);
        projectileTrail = undefined;
        if (event.kind === "hit") {
          targetBurst(event.point);
          if (event.hits === event.total) summonSwarm(event.point);
        } else {
          sparkBurst(event.point);
        }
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
      } else if (family === "trail") startDemoTrail(state);
      else if (family === "swarm") demoSteering(state);
      else if (family === "weather") weather.cycle();
      return true;
    },
  };
}
