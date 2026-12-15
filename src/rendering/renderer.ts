import { mat3, mat4 } from "gl-matrix";
import { CLEAR_COLOR } from "../config/rendering";
import type { WeatherVisual } from "../particles/weather";
import type { SceneCamera } from "../scene/camera";
import {
  ATTRIB,
  createFixedFunction,
  LIGHTING,
  TEXTURE_2D,
  TEXTURE_UNIT,
} from "../vendor/ff/ff";
import {
  createBox,
  createCylinder,
  createHorn,
  createPlane,
  createQuad,
  createSphere,
  VERTEX_SIZE,
  type MeshData,
} from "./geometry";

import { extractFrustum, visibleInFrustum } from "./frustum";
import type { SceneObject, SceneOverlay } from "./types";

function uploadMesh(gl: WebGL2RenderingContext, data: MeshData) {
  const vao = gl.createVertexArray();
  const vertices = gl.createBuffer();
  const indices = gl.createBuffer();
  if (!vao || !vertices || !indices)
    throw new Error("Unable to allocate mesh buffers.");
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, VERTEX_SIZE, 0);
  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, VERTEX_SIZE, 12);
  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, VERTEX_SIZE, 24);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return { vao, count: data.indices.length };
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  debug = false,
  culling = true,
) {
  const context = canvas.getContext("webgl2", { antialias: true });
  if (!context) throw new Error("WebGL2 is not available.");
  const gl: WebGL2RenderingContext = context;
  const ff = createFixedFunction(gl, { debug });
  gl.clearColor(...CLEAR_COLOR);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  ff.enable(LIGHTING);
  ff.setGlobalAmbient([0.36, 0.36, 0.38]);
  ff.setLight(0, { position: [-3, 7, 4, 0], diffuse: [0.75, 0.73, 0.7] });
  ff.enableLight(0);

  const meshes = {
    plane: uploadMesh(gl, createPlane()),
    box: uploadMesh(gl, createBox()),
    sphere: uploadMesh(gl, createSphere()),
    cylinder: uploadMesh(gl, createCylinder()),
    horn: uploadMesh(gl, createHorn()),
    quad: uploadMesh(gl, createQuad()),
  };
  const normal = mat3.create();
  const fullTexture = mat3.create();
  const overlayView = mat4.create();
  const overlayProjection = mat4.create();

  const viewProjection = mat4.create();
  let drawCalls = 0;
  let culled = 0;
  let frames = 0;
  let previousLight = "";
  let boundTexture: WebGLTexture | null = null;
  let boundVao: WebGLVertexArrayObject | null = null;
  // Reused list; depth is evaluated once per visible transparent object.
  const transparent: { object: SceneObject | null; depth: number }[] = [];
  const depthCache: { object: SceneObject | null; depth: number }[] = [];

  function drawObject(object: SceneObject): void {
    drawCalls++;
    const mesh = meshes[object.mesh];
    if (object.texture) {
      ff.enable(TEXTURE_2D);
      if (boundTexture !== object.texture) {
        gl.bindTexture(gl.TEXTURE_2D, object.texture);
        boundTexture = object.texture;
      }
      ff.setTextureMatrix(object.textureMatrix ?? fullTexture);
    } else {
      ff.disable(TEXTURE_2D);
    }
    ff.setModelMatrix(object.model);
    if (object.unlit) {
      ff.disable(LIGHTING);
      ff.setColor(object.color);
    } else {
      if (!mat3.normalFromMat4(normal, object.model))
        throw new Error("Invalid model transform.");
      ff.setNormalMatrix(normal);
      ff.enable(LIGHTING);
      ff.setMaterial({
        ambient: object.color,
        diffuse: object.color,
        specular: [0.08, 0.08, 0.08],
        shininess: 16,
      });
    }
    if (boundVao !== mesh.vao) {
      gl.bindVertexArray(mesh.vao);
      boundVao = mesh.vao;
    }
    ff.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  return {
    resize(width: number, height: number): void {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
    },
    async loadTexture(
      url: string,
      filter: "linear" | "nearest" = "linear",
      repeat = false,
      mipmaps = false,
    ) {
      const image = new Image();
      image.src = url;
      await image.decode();
      const texture = gl.createTexture();
      if (!texture) throw new Error("Unable to allocate texture.");
      const sampling = filter === "nearest" ? gl.NEAREST : gl.LINEAR;
      gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        mipmaps ? gl.LINEAR_MIPMAP_LINEAR : sampling,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sampling);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_WRAP_S,
        repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE,
      );
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_WRAP_T,
        repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE,
      );
      gl.bindTexture(gl.TEXTURE_2D, null);
      return texture;
    },
    render(
      objects: readonly SceneObject[],
      camera: SceneCamera,
      overlay?: SceneOverlay,
      climate?: WeatherVisual,
    ): { drawCalls: number; culled: number } {
      drawCalls = 0;
      culled = 0;
      boundTexture = null;
      boundVao = null;
      transparent.length = 0;
      const planes = culling
        ? extractFrustum(
            mat4.multiply(viewProjection, camera.projection, camera.view),
          )
        : null;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      ff.setViewMatrix(camera.view);
      ff.setProjectionMatrix(camera.projection);
      gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
      if (climate) {
        const lightKey = `${climate.from}:${climate.to}:${climate.mix}`;
        if (lightKey !== previousLight) {
          ff.setGlobalAmbient(climate.ambient);
          ff.setLight(0, { diffuse: climate.diffuse });
          previousLight = lightKey;
        }
      }
      // Sky first, with no depth writes: it can never hide world geometry.
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      for (const object of objects) {
        if (!object.sky) continue;
        if (object.transparent) gl.enable(gl.BLEND);
        drawObject(object);
        if (object.transparent) gl.disable(gl.BLEND);
      }
      gl.enable(gl.CULL_FACE);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
      const { view } = camera;
      for (const object of objects) {
        if (object.sky) continue;
        if (planes && !visibleInFrustum(object, planes)) {
          culled++;
          continue;
        }
        if (object.transparent) {
          const index = transparent.length;
          const depth = view[2] * object.model[12] + view[6] * object.model[13] + view[10] * object.model[14];
          let entry = depthCache[index];
          if (!entry) depthCache[index] = entry = { object, depth };
          else { entry.object = object; entry.depth = depth; }
          transparent.push(entry);
        } else drawObject(object);
      }

      for (let i = transparent.length; i < depthCache.length; i++) depthCache[i].object = null;
      if (transparent.length > 0) {
        transparent.sort((a, b) => a.depth - b.depth);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        for (const { object } of transparent) drawObject(object!);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      if (overlay) {
        ff.setViewMatrix(overlayView);
        mat4.ortho(
          overlayProjection,
          0,
          overlay.width,
          0,
          overlay.height,
          -1,
          1,
        );
        ff.setProjectionMatrix(overlayProjection);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        for (const object of overlay.objects) drawObject(object);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
      }
      gl.bindVertexArray(null);
      // Full per-draw validation is available with ?debug=1. In normal play,
      // sample GL error state once per 120 rendered frames instead.
      if (!debug && ++frames % 120 === 1) {
        const error = gl.getError();
        if (error !== gl.NO_ERROR && !gl.isContextLost())
          throw new Error(`WebGL error ${error}`);
      }
      return { drawCalls, culled };
    },
  };
}
