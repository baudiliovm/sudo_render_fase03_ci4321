import { GROUND } from "../config/scene";
import type { GameState } from "../game/types";
import type { createParticleSystem, ParticlePreset } from "./system";

const LEAF: ParticlePreset = {
  family: "weather", lifetime: [3, 4.5], size: [0.32, 0.56],
  endScale: 0.85, opacityEasing: "sine-in-out", fadeIn: 0.12,
  aspect: 1.55, color: [0.63, 0.77, 0.24, 0.92],
  acceleration: [0.8, -0.12, -0.3], drag: 0.5, spin: [-2.6, 2.6],
};
const PALETTE: ParticlePreset[] = [LEAF,
  { ...LEAF, color: [0.95, 0.77, 0.27, 0.92] },
  { ...LEAF, color: [0.86, 0.39, 0.13, 0.92] },
];

export function createWeather(system: ReturnType<typeof createParticleSystem>, random: () => number) {
  let enabled = true;
  let ticks = 0;
  let credit = 0;
  const between = (a: number, b: number) => a + (b - a) * random();
  return {
    step(state: GameState, dt: number): void {
      ticks++;
      if (!enabled || state.fall || ticks <= 36) return;
      // A smooth gust every 11 seconds; emission is independent of render FPS.
      const gust = Math.pow(0.5 + 0.5 * Math.sin(ticks * dt * 2 * Math.PI / 11), 4);
      credit += (4 + 3 * gust) * dt;
      while (credit >= 1) {
        credit -= 1;
        const yaw = state.bodyYaw + (state.cameraMode === "barrel" ? state.turretYaw : 0);
        const ahead = between(5, 20);
        const side = between(-10, 10);
        const x = state.x - ahead * Math.sin(yaw) + side * Math.cos(yaw);
        const z = state.z - ahead * Math.cos(yaw) - side * Math.sin(yaw);
        if (Math.abs(x - GROUND.center[0]) > GROUND.size[0] / 2 - 1 ||
            Math.abs(z - GROUND.center[2]) > GROUND.size[2] / 2 - 1) continue;
        system.emit(PALETTE[Math.min(2, Math.floor(random() * 3))], {
          position: [x, between(2.6, 5), z],
          velocity: [between(1.2, 2.1) + gust * 2, between(-0.45, -0.18), between(-0.65, 0.35)],
          flutterPhase: between(0, Math.PI * 2),
        });
      }
    },
    toggle(): void { enabled = !enabled; credit = 0; },
    reset(): void { ticks = 0; credit = 0; },
  };
}
