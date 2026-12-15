import bushUrl from "./assets/bush.png";
import atlasUrl from "./assets/hud.png";
import camouflageUrl from "./assets/textures/camouflage.svg";
import metalUrl from "./assets/textures/metal-neutral.png";
import sunsetUrl from "./assets/textures/sky-sunset.jpg";
import rainSkyUrl from "./assets/textures/sky-rain.jpg";
import rainUrl from "./assets/particles/rain.svg";
import skyUrl from "./assets/textures/sky-day.jpg";
import stoneUrl from "./assets/textures/stone.png";
import terrainUrl from "./assets/textures/terrain.png";
import woodUrl from "./assets/textures/wood.png";
import leafUrl from "./assets/particles/leaf.svg";
import ringUrl from "./assets/particles/ring.svg";
import smokeUrl from "./assets/particles/smoke.png";
import sparksUrl from "./assets/particles/sparks.png";
import swarmUrl from "./assets/particles/swarm.png";
import trailUrl from "./assets/particles/trail.png";
import { createGameState, updateGameState } from "./game/state";
import { createKeyboardInput } from "./input/keyboard";
import { createBattleEffects } from "./particles/effects";
import { createParticleRenderer } from "./particles/render";
import { createRenderer } from "./rendering/renderer";
import { getCamera } from "./scene/camera";
import { createScene } from "./scene/scene";
import "./styles/main.css";
import { createHud } from "./ui/hud";

const stage = document.querySelector<HTMLCanvasElement>("#stage");
if (!stage) throw new Error("Canvas element not found.");
const canvas = stage;

const options = new URLSearchParams(location.search);
const measure = options.get("perf") === "1";
const renderer = createRenderer(
  canvas,
  options.get("debug") === "1",
  options.get("cull") !== "0",
);
const [atlas, bushTexture, terrain, sky, metal, wood, stone, camouflage, sparks, smoke, trail, swarm, ring, weather, sunset, rainSky, rain] =
  await Promise.all([
    renderer.loadTexture(atlasUrl, "nearest"),
    renderer.loadTexture(bushUrl, "nearest"),
    renderer.loadTexture(terrainUrl, "linear", true, true),
    renderer.loadTexture(skyUrl, "linear", false, true),
    renderer.loadTexture(metalUrl, "linear", false, true),
    renderer.loadTexture(woodUrl, "linear", false, true),
    renderer.loadTexture(stoneUrl, "linear", false, true),
    renderer.loadTexture(camouflageUrl, "linear", false, true),
    renderer.loadTexture(sparksUrl),
    renderer.loadTexture(smokeUrl),
    renderer.loadTexture(trailUrl),
    renderer.loadTexture(swarmUrl),
    renderer.loadTexture(ringUrl, "linear", false, true),
    renderer.loadTexture(leafUrl, "linear", false, true),
    renderer.loadTexture(sunsetUrl, "linear", false, true),
    renderer.loadTexture(rainSkyUrl, "linear", false, true),
    renderer.loadTexture(rainUrl, "linear", false, true),
  ]);
const textures = {
  bush: bushTexture,
  terrain,
  sky,
  sunset,
  rainSky,
  metal,
  wood,
  stone,
  camouflage,
};
const state = createGameState();
const keyboard = createKeyboardInput(window);
const effects = createBattleEffects(Math.random, Math.floor(Math.random() * 4294967296));
const particleQuads = createParticleRenderer({ sparks, smoke, trail, swarm, ring, weather, rain });
const viewport = { width: 1, height: 1 };
let lastTime: number | null = null;
let hudKey = "";
let cachedHud: ReturnType<typeof createHud> | undefined;
let sampleStart = performance.now();
let samples = 0,
  rendered = 0,
  draws = 0,
  skipped = 0,
  cpuMs = 0;

function render(): void {
  const camera = getCamera(
    state,
    canvas.width / canvas.height,
    state.cameraMode,
  );
  const hudState = {
    camera: camera.mode,
    hits: state.hitTargets.filter(Boolean).length,
    targetCount: state.hitTargets.length,
    power: state.powerLevel,
    difficulty: state.difficulty,
    shots: state.shotsFired,
    inFlight: state.projectile !== null,
    falling: state.fall !== null,
  };
  const key = JSON.stringify([viewport.width, viewport.height, hudState]);
  if (cachedHud === undefined || key !== hudKey) {
    cachedHud = createHud(atlas, viewport, hudState);
    hudKey = key;
  }
  const climate = effects.weatherVisual();
  const objects = createScene(state, camera.eye, textures, climate);
  objects.push(...particleQuads(effects.system, camera));
  const stats = renderer.render(objects, camera, cachedHud, climate);
  if (measure) {
    rendered++;
    draws += stats.drawCalls;
    skipped += stats.culled;
  }
}

function resize(): void {
  viewport.width = Math.max(1, canvas.clientWidth);
  viewport.height = Math.max(1, canvas.clientHeight);
  // Optional ?scale=0.75 reduces raster workload without changing game/HUD layout.
  const requested = Number(options.get("scale") ?? "1");
  const resolution = Number.isFinite(requested)
    ? Math.max(0.5, Math.min(1, requested))
    : 1;
  const ratio = Math.min(window.devicePixelRatio, 2) * resolution;
  renderer.resize(
    Math.max(1, Math.round(viewport.width * ratio)),
    Math.max(1, Math.round(viewport.height * ratio)),
  );
  render();
}

resize();
new ResizeObserver(resize).observe(canvas);
window.addEventListener("resize", resize);

document.addEventListener("visibilitychange", () => {
  lastTime = null;
});

function frame(now: number): void {
  const cpuStart = measure ? performance.now() : 0;
  const dt = lastTime === null ? 0 : Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  const particlesChanged = effects.update(dt, state);
  const gameChanged = updateGameState(state, keyboard.read(), dt, effects.onGameEvent);
  effects.syncProjectile();
  let demoChanged = false;
  keyboard.forEachDemo((family) => {
    if (effects.demo(family, state)) demoChanged = true;
  });
  if (gameChanged || demoChanged || particlesChanged) {
    render();
  }
  if (measure) {
    samples++;
    cpuMs += performance.now() - cpuStart;
    const elapsed = now - sampleStart;
    if (elapsed >= 2000) {
      console.info("Sudo Render perf", {
        rafFPS: +((samples * 1000) / elapsed).toFixed(1),
        renderedFPS: +((rendered * 1000) / elapsed).toFixed(1),
        drawsPerRender: +(draws / Math.max(1, rendered)).toFixed(1),
        culledPerRender: +(skipped / Math.max(1, rendered)).toFixed(1),
        cpuMsPerTick: +(cpuMs / samples).toFixed(2),
      });
      sampleStart = now;
      samples = rendered = draws = skipped = cpuMs = 0;
    }
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
