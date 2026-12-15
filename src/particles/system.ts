import { vec3, type ReadonlyVec3 } from "gl-matrix";
import type { EasingCurve } from "./easing";
import { steerVelocity, type KinematicSteering } from "./steering";

const STEP = 1 / 120;
const CAPACITY = 96;
const FAMILIES = ["sparks", "smoke", "trail", "swarm", "weather"] as const;

export type ParticleFamily = (typeof FAMILIES)[number];
export type ParticleSprite = ParticleFamily | "ring" | "rain";
type Range = readonly [min: number, max: number];

export interface ParticlePreset {
  family: ParticleFamily;
  /** Optional visual override; simulation and capacity still use the family. */
  sprite?: ParticleSprite;
  lifetime: Range;
  size: Range;
  endScale: number;
  sizeEasing?: EasingCurve;
  opacityEasing?: EasingCurve;
  /** Optional fraction of lifetime used for a smooth fade-in. */
  fadeIn?: number;
  aspect: number;
  color: readonly [number, number, number, number];
  acceleration: ReadonlyVec3;
  /** Optional linear damping coefficient (inverse seconds). */
  drag?: number;
  spin: Range;
}

interface Orbit {
  center: ReadonlyVec3;
  radiansPerSecond: number;
}

export interface ParticleSpawn {
  position: ReadonlyVec3;
  velocity: ReadonlyVec3;
  orbit?: Orbit;
  steering?: KinematicSteering;
  flutterPhase?: number;
  /** Age at emission for stationary samples taken earlier in a frame. */
  initialAge?: number;
}

export interface Particle {
  readonly preset: ParticlePreset;
  readonly position: ReadonlyVec3;
  readonly age: number;
  readonly lifetime: number;
  readonly initialSize: number;
  readonly angle: number;
}

interface Slot {
  preset: ParticlePreset | null;
  position: vec3;
  velocity: vec3;
  orbit: Orbit | undefined;
  steering: KinematicSteering | undefined;
  flutterPhase: number | undefined;
  age: number;
  lifetime: number;
  initialSize: number;
  angle: number;
  spin: number;
}

function createSlot(): Slot {
  return {
    preset: null,
    position: vec3.create(),
    velocity: vec3.create(),
    orbit: undefined,
    steering: undefined,
    flutterPhase: undefined,
    age: 0,
    lifetime: 0,
    initialSize: 0,
    angle: 0,
    spin: 0,
  };
}

export function createParticleSystem(random = Math.random) {
  const pools = FAMILIES.map((family) => {
    const slots = Array.from({ length: family === "weather" ? 128 : CAPACITY }, createSlot);
    return {
      slots,
      // Keep indices sorted to preserve the previous slot visitation order.
      used: [] as number[],
      free: slots.map((_, i) => slots.length - 1 - i),
    };
  });
  const byFamily = new Map(FAMILIES.map((family, i) => [family, pools[i]]));
  function release(slot: Slot): void {
    slot.preset = null;
    slot.orbit = undefined;
    slot.steering = undefined;
    slot.flutterPhase = undefined;
  }
  function insertSorted(list: number[], index: number, descending = false): void {
    let low = 0, high = list.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (descending ? list[mid] > index : list[mid] < index) low = mid + 1;
      else high = mid;
    }
    list.splice(low, 0, index);
  }
  let remainder = 0;
  let active = 0;
  const sample = ([min, max]: Range) => min + (max - min) * random();

  return {
    emit(preset: ParticlePreset, spawn: ParticleSpawn): void {
      const pool = byFamily.get(preset.family)!;
      const index = pool.free.pop();
      if (index === undefined) return;
      const slot = pool.slots[index];
      slot.preset = preset;
      vec3.copy(slot.position, spawn.position);
      vec3.copy(slot.velocity, spawn.velocity);
      slot.orbit = spawn.orbit;
      slot.steering = spawn.steering;
      slot.flutterPhase = spawn.flutterPhase;
      slot.age = Math.max(0, spawn.initialAge ?? 0);
      slot.lifetime = sample(preset.lifetime);
      slot.initialSize = sample(preset.size);
      slot.angle = random() * Math.PI * 2;
      slot.spin = sample(preset.spin);
      if (slot.age >= slot.lifetime) {
        release(slot);
        pool.free.push(index);
        return;
      }
      insertSorted(pool.used, index);
      active++;
    },

    advance(dt: number, onStep?: (step: number) => void): boolean {
      const wasActive = active > 0;
      remainder += dt;
      while (remainder + 1e-10 >= STEP) {
        remainder = Math.max(0, remainder - STEP);
        for (const { slots, used, free } of pools) {
          let survivors = 0;
          for (let i = 0; i < used.length; i++) {
            const index = used[i];
            const slot = slots[index];
            const preset = slot.preset!;
            slot.age += STEP;
            if (slot.age >= slot.lifetime) {
              release(slot);
              insertSorted(free, index, true);
              active--;
              continue;
            }
            if (slot.steering) steerVelocity(slot.velocity, slot.position, slot.steering, STEP);
            else {
              vec3.scaleAndAdd(slot.velocity, slot.velocity, preset.acceleration, STEP);
              if (slot.flutterPhase !== undefined) {
                const phase = slot.flutterPhase + slot.age * 4;
                slot.velocity[1] += Math.sin(phase) * 0.85 * STEP;
                slot.velocity[2] += Math.cos(phase * 0.7) * 1.2 * STEP;
              }
              if (preset.drag) {
                const decay = Math.max(0, 1 - preset.drag * STEP);
                for (let axis = 0; axis < 3; axis++) slot.velocity[axis] *= decay;
              }
            }
            vec3.scaleAndAdd(slot.position, slot.position, slot.velocity, STEP);
            if (slot.orbit && !slot.steering) {
              const { center, radiansPerSecond } = slot.orbit;
              vec3.rotateY(slot.position, slot.position, center, radiansPerSecond * STEP);
            }
            slot.angle += slot.spin * STEP;
            used[survivors++] = index;
          }
          used.length = survivors;
        }
        onStep?.(STEP);
      }
      return wasActive || active > 0;
    },

    forEach(visit: (particle: Particle) => void): void {
      for (const { slots, used } of pools) {
        for (const index of used) visit(slots[index] as Slot & { preset: ParticlePreset });
      }
    },

    clear(): void {
      for (const { slots, used, free } of pools) {
        for (const index of used) release(slots[index]);
        used.length = 0;
        free.length = 0;
        for (let i = slots.length - 1; i >= 0; i--) free.push(i);
      }
      active = 0;
      remainder = 0;
    },
  };
}
