import { COMMANDERS } from "../config/scene";
import type { GameState, Vec3 } from "../game/types";
import { forEachAmbientShot, type AmbientFaction } from "../scene/ambient";
import type { createParticleSystem, ParticlePreset } from "./system";

const VOID_TRAIL: ParticlePreset = {
  family: "trail", lifetime: [0.32, 0.46], size: [0.8, 1.15],
  endScale: 1.35, opacityEasing: "sine-in-out", aspect: 1,
  color: [0.9, 0.16, 0.28, 0.85], acceleration: [0, 0, 0], spin: [0, 0],
};
const VOID_ECHO: ParticlePreset = { ...VOID_TRAIL, color: [0.18, 0.12, 0.22, 0.9] };
const MAGITEK_TRAIL: ParticlePreset = { ...VOID_TRAIL, color: [0.24, 0.86, 1, 0.9] };
const MAGITEK_ECHO: ParticlePreset = { ...VOID_TRAIL, color: [1, 0.76, 0.22, 0.9] };

const VOID_MOTE: ParticlePreset = {
  family: "swarm", lifetime: [1.5, 2.1], size: [0.28, 0.50],
  endScale: 0.68, sizeEasing: "sine-in-out", opacityEasing: "sine-in-out", aspect: 1,
  color: [0.94, 0.93, 0.88, 0.90], acceleration: [0, 0, 0], spin: [-0.8, 0.8],
};
const VOID_CRIMSON: ParticlePreset = { ...VOID_MOTE, color: [0.85, 0.12, 0.25, 0.95] };
const MAGITEK_MOTE: ParticlePreset = { ...VOID_MOTE, color: [0.25, 0.87, 1, 0.95] };
const MAGITEK_GOLD: ParticlePreset = { ...VOID_MOTE, color: [1, 0.79, 0.25, 0.95] };
const RANGE = 36;

// Uses the original pools and textures; no additional particle family or asset.
export function createFactionEffects(system: ReturnType<typeof createParticleSystem>, random: () => number) {
  let ticks = 0;
  const near = (state: GameState, x: number, z: number) =>
    (state.x - x) ** 2 + (state.z - z) ** 2 <= RANGE ** 2;

  function commanderAura(state: GameState, faction: AmbientFaction): void {
    const x = faction === "void" ? -COMMANDERS.x : COMMANDERS.x;
    const z = COMMANDERS.z;
    if (!near(state, x, z)) return;
    const center: Vec3 = [x, 1.3, z];
    for (let i = 0; i < 3; i++) {
      const angle = random() * 2 * Math.PI;
      const r = 1.3 + 0.5 * random();
      const preset = faction === "void"
        ? (i === 0 ? VOID_CRIMSON : VOID_MOTE)
        : (i === 0 ? MAGITEK_GOLD : MAGITEK_MOTE);
      system.emit(preset, {
        position: [x + r * Math.cos(angle), 0.75 + random() * 1.05, z + r * Math.sin(angle)],
        velocity: [0, 0.24 + 0.1 * random(), 0],
        orbit: { center, radiansPerSecond: faction === "void" ? -1.6 : 1.6 },
      });
    }
  }

  return {
    // Called exactly once per existing 120 Hz simulation step.
    step(state: GameState): void {
      ticks++;
      if (ticks % 4 === 0) {
        const time = ticks / 120;
        forEachAmbientShot(state.layout, time, (faction, point) => {
          if (!near(state, point[0], point[2])) return;
          const echo = ticks % 12 === 0;
          const preset = faction === "void"
            ? (echo ? VOID_ECHO : VOID_TRAIL)
            : (echo ? MAGITEK_ECHO : MAGITEK_TRAIL);
          system.emit(preset, { position: point, velocity: [0, 0, 0] });
        });
      }
      if (ticks % 60 === 0) {
        commanderAura(state, "void");
        commanderAura(state, "magitek");
      }
    },
    reset(): void { ticks = 0; },
  };
}
