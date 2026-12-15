import { mat3, mat4 } from "gl-matrix";
import type { Difficulty, PowerLevel } from "../game/types";
import type { SceneObject, SceneOverlay, Viewport } from "../rendering/types";
import type { CameraMode } from "../scene/camera";
import type { Color } from "../vendor/ff/ff";

const CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/ +#Á";
const COLUMNS = 8;
const ROWS = 6;
const CELLS = new Map(
  Array.from(CHARACTERS, (character, index) => {
    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    const matrix = mat3.fromValues(
      1 / COLUMNS,
      0,
      0,
      0,
      1 / ROWS,
      0,
      column / COLUMNS,
      (ROWS - 1 - row) / ROWS,
      1,
    );
    return [character, matrix] as const;
  }),
);

const CAMERA_NAMES: Record<CameraMode, string> = {
  chase: "TERCERA PERSONA",
  top: "CENITAL",
  barrel: "PRIMERA PERSONA",
};

const HUD_COLORS = {
  panel: [0.06, 0.1, 0.09, 0.88],
  edge: [0.52, 0.67, 0.43, 0.85],
  label: [0.71, 0.81, 0.66],
  value: [0.99, 0.97, 0.88],
  powerOn: [0.72, 0.94, 0.49],
  powerOff: [0.25, 0.35, 0.28],
  shadow: [0.04, 0.06, 0.04, 0.86],
} satisfies Record<string, Color>;

interface HudState {
  camera: CameraMode;
  hits: number;
  targetCount: number;
  power: PowerLevel;
  difficulty: Difficulty;
  shots: number;
  inFlight: boolean;
  falling: boolean;
}

export function createHud(
  atlas: WebGLTexture,
  viewport: Viewport,
  state: HudState,
): SceneOverlay {
  const { width, height } = viewport;
  const objects: SceneObject[] = [];
  const scale = Math.min(1.5, width / 375);

  function quad(
    x: number,
    y: number,
    w: number,
    h: number,
    color: Color,
    character?: string,
  ): void {
    const model = mat4.fromTranslation(mat4.create(), [
      x + w / 2,
      height - y - h / 2,
      0,
    ]);
    mat4.scale(model, model, [w, h, 1]);
    const textureMatrix =
      character === undefined ? undefined : CELLS.get(character);
    objects.push({
      mesh: "quad",
      model,
      color,
      unlit: true,
      ...(textureMatrix && { texture: atlas, textureMatrix }),
    });
  }

  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: Color,
  ): void {
    for (const [index, character] of Array.from(value).entries()) {
      if (character === " ") continue;
      quad(x + index * 7 * size, y, 8 * size, 8 * size, color, character);
    }
  }

  const margin = 12 * scale;
  const labelSize = 0.82 * scale;
  const score = `${state.hits}/${state.targetCount}`;
  const cameraWidth = 131 * scale;
  const scoreWidth = 74 * scale;
  const powerWidth = 74 * scale;
  const scoreX = (width - scoreWidth) / 2;
  const powerX = width - margin - powerWidth;

  for (const [x, panelWidth] of [
    [margin, cameraWidth],
    [scoreX, scoreWidth],
    [powerX, powerWidth],
  ]) {
    quad(x, margin, panelWidth, 35 * scale, HUD_COLORS.panel);
    quad(x, margin, panelWidth, scale, HUD_COLORS.edge);
  }

  text(
    "CÁMARA",
    margin + 9 * scale,
    margin + 7 * scale,
    labelSize,
    HUD_COLORS.label,
  );
  text(
    CAMERA_NAMES[state.camera],
    margin + 9 * scale,
    margin + 20 * scale,
    scale,
    HUD_COLORS.value,
  );
  text(
    "PUNTAJE",
    (width - 7 * 7 * labelSize) / 2,
    margin + 7 * scale,
    labelSize,
    HUD_COLORS.label,
  );
  text(
    score,
    (width - score.length * 7 * scale) / 2,
    margin + 20 * scale,
    scale,
    HUD_COLORS.value,
  );
  text(
    "FUERZA",
    powerX + 11 * scale,
    margin + 7 * scale,
    labelSize,
    HUD_COLORS.label,
  );

  for (let i = 0; i < 3; i++) {
    const color = i < state.power ? HUD_COLORS.powerOn : HUD_COLORS.powerOff;
    quad(
      powerX + (9 + 19 * i) * scale,
      margin + 17 * scale,
      17 * scale,
      14 * scale,
      color,
      "#",
    );
  }

  // All status text uses the existing glyph atlas and orthographic pass.
  const difficulty = { normal: "NORMAL", hard: "DIFICIL", extreme: "EXTREMO" }[
    state.difficulty
  ];
  const status = state.falling
    ? "CAYENDO"
    : state.hits === state.targetCount
      ? "VICTORIA"
      : state.inFlight
        ? "EN VUELO"
        : "LISTO";
  const bottomScale = Math.min(scale, width / 440);
  const bottomWidth = 418 * bottomScale;
  const bottomX = (width - bottomWidth) / 2;
  const bottomY = height - 49 * bottomScale;
  quad(bottomX, bottomY, bottomWidth, 39 * bottomScale, HUD_COLORS.panel);
  quad(bottomX, bottomY, bottomWidth, bottomScale, HUD_COLORS.edge);
  const first = `${difficulty}  /  DISPAROS ${state.shots}  /  ${status}`;
  const controls = "WASD FLECHAS C V 123 789 R / EFECTOS 4 5 6 0 / CLIMA L";
  text(
    first,
    (width - first.length * 7 * bottomScale) / 2,
    bottomY + 7 * bottomScale,
    bottomScale,
    HUD_COLORS.value,
  );
  text(
    controls,
    (width - controls.length * 7 * bottomScale) / 2,
    bottomY + 22 * bottomScale,
    bottomScale,
    HUD_COLORS.label,
  );

  if (state.camera === "barrel") {
    const size = 20 * scale;
    const x = (width - size) / 2;
    const y = (height - size) / 2;
    quad(x + scale, y + scale, size, size, HUD_COLORS.shadow, "+");
    quad(x, y, size, size, HUD_COLORS.value, "+");
  }

  return { width, height, objects };
}
