import { mat4 } from "gl-matrix";
import type { BattlefieldLayout, Vec3 } from "../game/types";
import type { SceneObject } from "../rendering/types";
import { getTankTransforms } from "./turret";

const PERIOD = 7;
const FLIGHT = 1.2;

function offset(pair: number): number {
  return pair * 2.1 + 0.25;
}

function phase(time: number, pair: number): number {
  return (time + offset(pair)) % PERIOD;
}

function receiver(pair: number, cycle: number): number {
  return pair + (cycle % 2 === 1 ? 0 : 3);
}

// Emit exactly once when a visual tracer reaches its destination. The same
// schedule and receiver are used by createAmbientShots; no gameplay events.
export function forEachAmbientImpact(
  layout: BattlefieldLayout,
  start: number,
  end: number,
  visit: (tankIndex: number, point: Vec3, time: number) => void,
): void {
  if (end <= start) return;
  for (let pair = 0; pair < 3; pair++) {
    let cycle = Math.max(0, Math.floor((start + offset(pair) - FLIGHT) / PERIOD));
    for (;;) {
      const time = cycle * PERIOD + FLIGHT - offset(pair);
      if (time > end) break;
      const index = receiver(pair, cycle++);
      const tank = layout.parkedTanks[index];
      if (time > start && tank) visit(index, [tank.x, 1.4, tank.z], time);
    }
  }
}

export function ambientActive(time: number): boolean {
  return [0, 1, 2].some((pair) => phase(time, pair) < FLIGHT);
}

export type AmbientFaction = "void" | "magitek";

const muzzleCache = new WeakMap<BattlefieldLayout, Vec3[]>();

function ambientMuzzles(layout: BattlefieldLayout): Vec3[] {
  let points = muzzleCache.get(layout);
  if (!points) {
    points = layout.parkedTanks.map((tank) => {
      const { muzzle } = getTankTransforms({ ...tank, y: tank.y ?? 0 });
      return [muzzle[12], muzzle[13], muzzle[14]];
    });
    muzzleCache.set(layout, points);
  }
  return points;
}

// One shared trajectory for the rendered projectile and its particle emitter.
export function forEachAmbientShot(
  layout: BattlefieldLayout,
  time: number,
  visit: (faction: AmbientFaction, point: Vec3, muzzle: Vec3, progress: number) => void,
): void {
  for (let pair = 0; pair < 3; pair++) {
    const p = phase(time, pair);
    if (p >= FLIGHT) continue;
    const cycle = Math.floor((time + offset(pair)) / PERIOD);
    const toIndex = receiver(pair, cycle);
    const fromIndex = toIndex < 3 ? toIndex + 3 : toIndex - 3;
    const to = layout.parkedTanks[toIndex];
    const muzzle = ambientMuzzles(layout)[fromIndex];
    if (!to || !muzzle) continue;
    const u = p / FLIGHT;
    const point: Vec3 = [
      muzzle[0] + (to.x - muzzle[0]) * u,
      muzzle[1] + (1.4 - muzzle[1]) * u + 0.7 * 4 * u * (1 - u),
      muzzle[2] + (to.z - muzzle[2]) * u,
    ];
    visit(fromIndex < 3 ? "void" : "magitek", point, muzzle, u);
  }
}

// Separate visual animation: never enters player projectile state or scoring.
export function createAmbientShots(
  layout: BattlefieldLayout,
  time: number,
): SceneObject[] {
  const objects: SceneObject[] = [];
  forEachAmbientShot(layout, time, (faction, point, muzzle, u) => {
    const model = mat4.fromTranslation(mat4.create(), point);
    mat4.scale(model, model, [0.38, 0.13, 0.13]);
    const color: SceneObject["color"] = faction === "void" ? [1, 0.88, 0.92] : [0.35, 0.87, 1];
    objects.push({ mesh: "sphere", model, color, unlit: true });
    if (u < 0.08) {
      const flash = mat4.fromTranslation(mat4.create(), muzzle);
      const size = 0.35 * (1 - u / 0.08) + 0.08;
      mat4.scale(flash, flash, [size, size, size]);
      objects.push({ mesh: "sphere", model: flash, color, unlit: true });
    }
  });
  return objects;
}
