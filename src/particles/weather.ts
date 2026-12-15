import { GROUND } from "../config/scene";
import type { GameState } from "../game/types";
import type { createParticleSystem, ParticlePreset } from "./system";

export const WEATHER_MODES = ["clear", "sunset", "rain"] as const;
export type WeatherMode = (typeof WEATHER_MODES)[number];
export type WeatherColor = [number, number, number];
export interface WeatherVisual {
  from: WeatherMode;
  to: WeatherMode;
  mix: number;
  ambient: WeatherColor;
  diffuse: WeatherColor;
}
const LIGHTS: Record<WeatherMode, { ambient: WeatherColor; diffuse: WeatherColor }> = {
  clear: { ambient: [0.36, 0.36, 0.38], diffuse: [0.75, 0.73, 0.7] },
  sunset: { ambient: [0.43, 0.32, 0.40], diffuse: [0.92, 0.57, 0.36] },
  rain: { ambient: [0.36, 0.40, 0.46], diffuse: [0.43, 0.48, 0.55] },
};
export function chooseWeather(value: number): WeatherMode {
  return value < 0.40 ? "clear" : value < 0.80 ? "sunset" : "rain";
}
const LEAF: ParticlePreset = {
  family: "weather", lifetime: [4.5, 6], size: [0.32, 0.56],
  endScale: 0.85, opacityEasing: "sine-in-out", fadeIn: 0.12,
  aspect: 1.55, color: [0.63, 0.77, 0.24, 0.92],
  acceleration: [0.8, -0.12, -0.3], drag: 0.5, spin: [-2.6, 2.6],
};
const PALETTE: ParticlePreset[] = [LEAF,
  { ...LEAF, color: [0.95, 0.77, 0.27, 0.92] },
  { ...LEAF, color: [0.86, 0.39, 0.13, 0.92] },
];
const RAIN: ParticlePreset = {
  family: "weather", sprite: "rain", lifetime: [0.65, 0.90], size: [0.10, 0.15],
  endScale: 1, fadeIn: 0.08, aspect: 12, color: [0.72, 0.85, 1, 0.76],
  acceleration: [0, -0.4, 0], spin: [0, 0],
};
const CELL = 16;
const NX = Math.ceil(GROUND.size[0] / CELL);
const NZ = Math.ceil(GROUND.size[2] / CELL);
const MIN_X = GROUND.center[0] - GROUND.size[0] / 2;
const MIN_Z = GROUND.center[2] - GROUND.size[2] / 2;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
// Activate a neighborhood of fixed world cells. Camera orientation and the
// tank's precise position within a cell never affect spawn coordinates.
export function weatherCellBounds(x: number, z: number) {
  const ix = clamp(Math.floor((x - MIN_X) / CELL), 0, NX - 1);
  const iz = clamp(Math.floor((z - MIN_Z) / CELL), 0, NZ - 1);
  return {
    minX: MIN_X + Math.max(0, ix - 1) * CELL + 0.5,
    maxX: Math.min(MIN_X + (ix + 2) * CELL, MIN_X + GROUND.size[0]) - 0.5,
    minZ: MIN_Z + Math.max(0, iz - 1) * CELL + 0.5,
    maxZ: Math.min(MIN_Z + (iz + 2) * CELL, MIN_Z + GROUND.size[2]) - 0.5,
  };
}
const TRANSITION = 2.4;
export function createWeather(system: ReturnType<typeof createParticleSystem>, random: () => number, seed = 0) {
  // Weather timing uses its own seeded stream, independent of combat particles.
  let rng = seed >>> 0;
  const next = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 4294967296;
  let from = chooseWeather(next()), to = from;
  let blendTime = TRANSITION, elapsed = 0, credit = 0;
  let nextChange = 45 + next() * 20;
  const between = (a: number, b: number) => a + (b - a) * random();
  function change(mode: WeatherMode) {
    if (mode === to) return;
    // During an interrupted transition keep the dominant sky as the source.
    from = blendTime >= TRANSITION / 2 ? to : from;
    to = mode;
    blendTime = from === to ? TRANSITION : 0;
    credit = 0;
  }
  return {
    step(state: GameState, dt: number): void {
      elapsed += dt;
      blendTime = Math.min(TRANSITION, blendTime + dt);
      if (elapsed >= nextChange) {
        change(chooseWeather(next()));
        nextChange = elapsed + 45 + next() * 20;
      }
      if (state.fall || elapsed <= 0.30) return;
      const gust = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 2 * Math.PI / 11), 4);
      const rainy = to === "rain";
      credit += (rainy ? 100 : 7 + 3 * gust) * dt;
      while (credit >= 1) {
        credit -= 1;
        const cell = weatherCellBounds(state.x, state.z);
        const x = between(cell.minX, cell.maxX), z = between(cell.minZ, cell.maxZ);
        if (rainy) {
          system.emit(RAIN, {
            position: [x, between(8.8, 11.5), z],
            velocity: [between(0.6, 1.3), between(-9, -8), between(-0.4, 0.2)],
          });
        } else {
          system.emit(PALETTE[Math.min(2, Math.floor(random() * 3))], {
            position: [x, between(3.4, 6.2), z],
            velocity: [between(1.2, 2.1) + gust * 2, between(-0.45, -0.18), between(-0.65, 0.35)],
            flutterPhase: between(0, Math.PI * 2),
          });
        }
      }
    },
    cycle(): void {
      change(WEATHER_MODES[(WEATHER_MODES.indexOf(to) + 1) % WEATHER_MODES.length]);
      nextChange = elapsed + 45 + next() * 20;
    },
    visual(): WeatherVisual {
      const mix = (1 - Math.cos(Math.PI * blendTime / TRANSITION)) / 2;
      const lerp = (a: WeatherColor, b: WeatherColor): WeatherColor => [
        a[0] + (b[0] - a[0]) * mix, a[1] + (b[1] - a[1]) * mix, a[2] + (b[2] - a[2]) * mix,
      ];
      return { from, to, mix, ambient: lerp(LIGHTS[from].ambient, LIGHTS[to].ambient),
        diffuse: lerp(LIGHTS[from].diffuse, LIGHTS[to].diffuse) };
    },
    reset(): void {
      from = to = chooseWeather(next());
      blendTime = TRANSITION;
      elapsed = credit = 0;
      nextChange = 45 + next() * 20;
    },
  };
}
