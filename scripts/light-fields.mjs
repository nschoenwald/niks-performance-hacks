/*
 * Fog, ghost light and fairy light nest noise in noise for every pixel. Most of that only depends on the position in
 * the light and the time, and it is smooth. So these values, the light's "fields", are drawn first into a small
 * texture with a quarter to half of the light's resolution. The light then reads them and computes the rest, e.g. its
 * mix with the map below, in full resolution.
 *
 * Based on Prime Performance by Codas (MIT license).
 */

import { replaceCode } from "./glsl.mjs";
import { getNoiseTexture, NOISE_SAMPLER } from "./noise-textures.mjs";
import { LIGHT_FIELDS, profiler } from "./profiler.mjs";

/** Lights smaller than this (pixels on the screen) compute their fields themselves. */
const MIN_SCREEN_SIZE = 128;

/** Largest side of a field texture. */
const MAX_SIZE = 2048;

/** Frames after which the texture of a light that isn't drawn anymore is freed. */
const KEEP_FRAMES = 120;

const DISTORTIONS = {
  octaves: 3,
  code: `
    float distortion1 = fbm(vec2(
      fbm(vUvs * 3.0 + time * 0.50),
      fbm((-vUvs + vec2(1.)) * 5.0 + time * INVTHREE)));
    float distortion2 = fbm(vec2(
      fbm(-vUvs * 3.0 + time * 0.50),
      fbm((-vUvs + vec2(1.)) * 5.0 - time * INVTHREE)));`,
  fields: "vec3(distortion1, distortion2, fbm(vec2(time + distortion1, time + distortion2)))",
  read: "float distortion1 = nphF.x;\n float distortion2 = nphF.y;",
  edits: [["fbm(vec2(time + distortion1, time + distortion2))", "nphF.z"]]
};

const FOG = {
  octaves: 4,
  code: `
    vec2 uv = vUvs;
    vec2 p = uv.xy * 8.0;
    float q = fbm(p - time * 0.1);
    vec2 r = vec2(fbm(p + q - time * 0.5 - p.x - p.y),
                  fbm(p + q - time * 0.3));`,
  fields: "vec3(r, fbm(p + r))",
  read: "vec2 r = nphF.xy;",
  edits: [["fbm(p + r)", "nphF.z"]]
};

/**
 * What can be drawn in advance. A shader is recognized by its code, see glsl.mjs.
 * - code: Foundry's code that computes the fields from vUvs and time only
 * - fields: the fields, a vec3 of the code's variables
 * - read: replaces the code, with the fields in nphF
 * - edits: further replacements
 */
const SPECS = { distortions: DISTORTIONS, fog: FOG };

const getFbm = octaves => foundry.canvas.rendering.shaders.AbstractBaseShader.FBM(octaves, 1.0);

/** The function computing the fields for a position in the light. */
const getFieldFunction = ({ code, fields }) => `
vec3 nphComputeFields(in vec2 nphUv) {
  ${code.replace(/\bvUvs\b/g, "nphUv")}
  return ${fields};
}`;

/**
 * @param {string} source   A fragment shader with the noise sampler, without comments
 * @returns {string|null}   The source reading the fields, null if there is nothing to draw in advance
 */
export function patchLightFields(source) {
  for (const [id, spec] of Object.entries(SPECS)) {
    const fbm = getFbm(spec.octaves);
    const patched = replaceCode(source, [
      [spec.code, `vec3 nphF = nphUseFields ? texture2D(nphFields, vUvs).rgb : nphComputeFields(vUvs);\n${spec.read}`],
      ...spec.edits,
      [fbm, `${fbm}
#define NPH_FIELDS_${id}
uniform sampler2D nphFields;
uniform bool nphUseFields;
${getFieldFunction(spec)}`]
    ]);
    if (patched) return patched;
  }
  return null;
}

/* -------------------------------------------- */
/*  Drawing the fields                          */
/* -------------------------------------------- */

const VERTEX = `precision highp float;
attribute vec2 aVertexPosition;
uniform vec4 area;
varying vec2 vFieldUv;
void main() {
  vFieldUv = mix(area.xy, area.zw, aVertexPosition);
  gl_Position = vec4(vFieldUv * 2.0 - 1.0, 0.0, 1.0);
}`;

const getFragment = spec => `precision highp float;
const float INVTHREE = 1.0 / 3.0;
uniform float time;
varying vec2 vFieldUv;
${NOISE_SAMPLER}
${getFbm(spec.octaves)}
${getFieldFunction(spec)}
void main() { gl_FragColor = vec4(nphComputeFields(vFieldUv), 1.0); }`;

/** Shaders that draw fields, by spec id */
const fieldShaders = {};

/** The spec of each light shader program, null for programs without fields */
const programSpecs = new WeakMap();

/** @type {Map<AdaptiveLightingShader, {texture: PIXI.RenderTexture, state: string, frame: number}>} */
const entries = new Map();

let geometry;
let state;
let enabled = false;
let listening = false;
let frame = 0;

/** Switch the light fields. Lights compute their fields themselves while this is off. */
export function setLightFields(value) {
  enabled = value;
  // Without the noise texture no light can use fields
  if (!getNoiseTexture() || listening) return;
  listening = true;
  const { renderer } = canvas.app;
  renderer.on("prerender", () => {
    if (renderer.objectRenderer.renderingToScreen) update(renderer);
  });
}

function getSpecId(shader) {
  const { program } = shader;
  if (!programSpecs.has(program)) {
    programSpecs.set(program, program.fragmentSrc.match(/#define NPH_FIELDS_(\w+)/)?.[1] ?? null);
  }
  return programSpecs.get(program);
}

/** PIXI is about to draw the canvas: draw all fields that changed. No other render target is bound yet. */
function update(renderer) {
  frame++;
  const jobs = [];
  if (canvas.ready || entries.size) {
    for (const source of canvas.effects?.lightSources ?? []) {
      const { shader, mesh } = source.layers?.coloration ?? {};
      const id = shader?.program && getSpecId(shader);
      if (!id) continue;
      const view = (enabled && source.active && mesh?.visible) ? getView(source, renderer) : null;
      shader.uniforms.nphUseFields = !!view;
      if (view) prepare(shader, id, view, jobs);
    }
  }
  if (jobs.length) profiler.measure(LIGHT_FIELDS, () => draw(renderer, jobs));
  for (const [shader, entry] of entries) {
    if (frame - entry.frame <= KEEP_FRAMES) continue;
    // Foundry destroys the shader when the light gets another animation. The uniforms getter would throw then
    const uniforms = shader.uniformGroup?.uniforms;
    if (uniforms?.nphFields === entry.texture) uniforms.nphFields = PIXI.Texture.EMPTY;
    entry.texture.destroy(true);
    entries.delete(shader);
  }
}

/**
 * The size of the texture and the part of the light on the screen (in the light's coordinates, 0 to 1).
 * @returns {{size: number, area: number[]}|null}   null if the light is small or off the screen
 */
function getView({ x, y, radius }, renderer) {
  const { stage } = canvas;
  const pixels = 2 * radius * stage.scale.x * renderer.resolution;
  if (!(pixels >= MIN_SCREEN_SIZE)) return null;

  // The stage has no parent. Its world transform is still the one of the last frame
  stage.transform.updateLocalTransform();
  const { width, height } = renderer.screen;
  const min = stage.localTransform.applyInverse({ x: 0, y: 0 });
  const max = stage.localTransform.applyInverse({ x: width, y: height });
  const size = Math.min(MAX_SIZE, 2 ** (Math.floor(Math.log2(pixels)) - 1));
  // Whole texels, with some more around them for the texture filter
  const start = (value, center) => Math.clamp(Math.floor((((value - center) / radius) + 1) / 2 * size) - 2, 0, size) / size;
  const end = (value, center) => Math.clamp(Math.ceil((((value - center) / radius) + 1) / 2 * size) + 2, 0, size) / size;
  const area = [start(min.x, x), start(min.y, y), end(max.x, x), end(max.y, y)];
  if ((area[0] >= area[2]) || (area[1] >= area[3])) return null;
  return { size, area };
}

/** Get the light's texture, and draw its fields unless nothing changed (e.g. the animation is paused). */
function prepare(shader, id, { size, area }, jobs) {
  let entry = entries.get(shader);
  if (entry && (entry.texture.width !== size)) {
    entry.texture.destroy(true);
    entry = null;
  }
  if (!entry) {
    entry = {
      texture: PIXI.RenderTexture.create({
        width: size,
        height: size,
        resolution: 1,
        type: PIXI.TYPES.HALF_FLOAT,
        format: PIXI.FORMATS.RGBA,
        scaleMode: PIXI.SCALE_MODES.LINEAR,
        wrapMode: PIXI.WRAP_MODES.CLAMP,
        mipmap: PIXI.MIPMAP_MODES.OFF
      })
    };
    entries.set(shader, entry);
  }
  entry.frame = frame;
  shader.uniforms.nphFields = entry.texture;
  const { time } = shader.uniforms;
  const key = `${time},${area}`;
  if (entry.state === key) return;
  entry.state = key;
  jobs.push({ id, texture: entry.texture, time, area });
}

function draw(renderer, jobs) {
  geometry ??= new PIXI.Geometry().addAttribute("aVertexPosition", [0, 0, 1, 0, 0, 1, 1, 1], 2);
  if (!state) {
    state = new PIXI.State();
    state.blend = false;
  }
  for (const { id, texture, time, area } of jobs) {
    const shader = fieldShaders[id] ??= PIXI.Shader.from(VERTEX, getFragment(SPECS[id]),
      { nphNoise: getNoiseTexture(), time: 0, area: new Float32Array(4) });
    shader.uniforms.time = time;
    shader.uniforms.area = area;
    renderer.renderTexture.bind(texture);
    renderer.state.set(state);
    renderer.shader.bind(shader);
    renderer.geometry.bind(geometry, shader);
    renderer.geometry.draw(PIXI.DRAW_MODES.TRIANGLE_STRIP);
  }
  renderer.renderTexture.bind(null);
}
