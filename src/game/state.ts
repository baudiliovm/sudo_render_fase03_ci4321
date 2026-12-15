import { AIMING, PROJECTILE } from "../config/gameplay";
import { GROUND, TANK_COLORS } from "../config/scene";
import { ambientActive } from "../scene/ambient";
import { getSolidBounds } from "./collision";
import { droneOffset } from "./drone-motion";
import { moveTank } from "./movement";
import { firstImpact, launchProjectile, projectilePosition } from "./physics";
import { generateBattlefield, nextBattlefieldSeed } from "./procedural";
import { getTargetPosition } from "./targets";
import type { AimingInput, Difficulty, GameEvent, GameState } from "./types";

function freshState(difficulty: Difficulty, seed: number): GameState {
  const layout = generateBattlefield(difficulty, seed);
  return {
    x: 0,
    z: 0,
    y: 0,
    fall: null,
    bodyYaw: 0,
    turretYaw: 0,
    elevation: AIMING.initialElevation,
    cameraMode: "chase",
    colorIndex: 0,
    powerLevel: 1,
    projectile: null,
    hitTargets: layout.targets.map(() => false),
    shotsFired: 0,
    difficulty,
    targetTime: 0,
    ambientTime: 0,
    layout,
  };
}

export function createGameState(
  difficulty: Difficulty = "normal",
  seed = nextBattlefieldSeed(0, difficulty),
): GameState {
  return freshState(difficulty, seed);
}

export function resetGameState(state: GameState): void {
  const seed = nextBattlefieldSeed(state.layout.seed, state.difficulty);
  Object.assign(state, freshState(state.difficulty, seed));
}

export function updateGameState(
  state: GameState,
  input: AimingInput,
  dt: number,
  onEvent?: (event: GameEvent) => void,
): boolean {
  if (input.reset) {
    resetGameState(state);
    onEvent?.({ kind: "reset", seed: state.layout.seed });
    return true;
  }

  let changed = false;
  if (input.cycleColor) {
    state.colorIndex = (state.colorIndex + 1) % TANK_COLORS.length;
    changed = true;
  }
  if (input.cycleCamera) {
    const modes = ["chase", "top", "barrel"] as const;
    state.cameraMode =
      modes[(modes.indexOf(state.cameraMode) + 1) % modes.length];
    changed = true;
  }
  if (input.difficulty !== undefined && input.difficulty !== state.difficulty) {
    // A changed layout could put an obstacle at the old player position.
    // Start at the reserved spawn; preserve visual preferences and selected power.
    const { cameraMode, colorIndex, powerLevel } = state;
    Object.assign(
      state,
      freshState(
        input.difficulty,
        nextBattlefieldSeed(state.layout.seed, input.difficulty),
      ),
    );
    Object.assign(state, { cameraMode, colorIndex, powerLevel });
    onEvent?.({
      kind: "difficulty",
      difficulty: state.difficulty,
      seed: state.layout.seed,
    });
    changed = true;
  }
  if (input.powerLevel !== undefined && input.powerLevel !== state.powerLevel) {
    state.powerLevel = input.powerLevel;
    changed = true;
  }

  if (state.fall !== null) {
    state.fall.elapsed += dt;
    state.x += state.fall.vx * dt;
    state.z += state.fall.vz * dt;
    state.y = -0.5 * PROJECTILE.gravity * state.fall.elapsed ** 2;
    if (state.y < -12) {
      resetGameState(state);
      onEvent?.({ kind: "reset", seed: state.layout.seed });
      return true;
    }
    changed = true;
  } else {
    const nextPose = moveTank(
      state,
      input,
      dt,
      state.cameraMode,
      state.layout.obstacles,
      getSolidBounds(state.layout, state.ambientTime + dt),
    );
    if (
      nextPose.x !== state.x ||
      nextPose.z !== state.z ||
      nextPose.bodyYaw !== state.bodyYaw ||
      nextPose.turretYaw !== state.turretYaw ||
      nextPose.elevation !== state.elevation
    ) {
      Object.assign(state, nextPose);
      changed = true;
    }
    if (
      Math.abs(state.x - GROUND.center[0]) > GROUND.size[0] / 2 ||
      Math.abs(state.z - GROUND.center[2]) > GROUND.size[2] / 2
    ) {
      const heading =
        state.cameraMode === "barrel"
          ? state.bodyYaw + state.turretYaw
          : state.bodyYaw;
      const speed = input.drive * AIMING.movementSpeed;
      state.fall = {
        elapsed: 0,
        vx: -Math.sin(heading) * speed,
        vz: -Math.cos(heading) * speed,
      };
      changed = true;
    }
  }
  if (input.fire && state.projectile === null && state.fall === null) {
    state.projectile = launchProjectile(state, state.powerLevel);
    state.shotsFired++;
    onEvent?.({
      kind: "fire",
      power: state.powerLevel,
      shots: state.shotsFired,
      projectile: state.projectile,
    });
    changed = true;
  }
  // Evaluate the ballistic formula from launch time, not by accumulating
  // a displacement per frame. This keeps the trajectory independent of FPS.
  if (state.projectile !== null && dt > 0) {
    const shot = state.projectile;
    const end = shot.elapsed + dt;
    const impact = firstImpact(
      shot,
      shot.elapsed,
      end,
      state.layout.targets,
      state.hitTargets,
      (index, shotTime) =>
        getTargetPosition(
          index,
          state.difficulty,
          state.targetTime + (shotTime - shot.elapsed),
          state.layout.targets,
          state.layout.seed,
        ),
      getSolidBounds(state.layout),
      (index, shotTime) =>
        state.layout.obstacles[index]?.kind === "air"
          ? droneOffset(
              index,
              state.layout.seed,
              state.ambientTime + shotTime - shot.elapsed,
            )
          : undefined,
    );
    if (impact !== null) {
      const contact = {
        point: projectilePosition(shot, impact.time),
        flightTime: impact.time,
      };
      if (impact.kind === "target") {
        state.hitTargets[impact.index] = true;
        const hits = state.hitTargets.filter(Boolean).length;
        onEvent?.({
          kind: "hit",
          index: impact.index,
          hits,
          total: state.layout.targets.length,
          ...contact,
        });
        if (hits === state.layout.targets.length)
          onEvent?.({ kind: "won", shots: state.shotsFired });
      } else if (impact.kind === "obstacle") {
        onEvent?.({ kind: "obstacle", index: impact.index, ...contact });
      } else {
        onEvent?.({ kind: "ground", ...contact });
      }
      state.projectile = null;
    } else {
      shot.elapsed = end;
    }
    changed = true;
  }
  if (dt > 0 && state.difficulty !== "normal") {
    state.targetTime += dt;
    if (state.hitTargets.some((hit) => !hit)) changed = true;
  }
  // Advance the clock even when idle; draw only while a tracer is visible
  // or on the frame on which the last tracer disappears.
  if (dt > 0) {
    const wasActive = ambientActive(state.ambientTime);
    state.ambientTime += dt;
    if (
      wasActive ||
      ambientActive(state.ambientTime) ||
      state.layout.obstacles.some((o) => o.kind === "air")
    )
      changed = true;
  }
  return changed;
}
