/*
 * Foundry's animated lights compute their noise in the fragment shader: every noise() call computes four pseudo-random
 * numbers, and fog, ghost lights or smoke need dozens of calls for each pixel. The random numbers repeat every
 * 1000 units, so a texture with 1000 x 1000 of them holds all there are. noise() then is a single texture read:
 * the texture filter of the graphics card mixes the four neighbors just as Foundry's code does.
 *
 * Foundry's formula multiplies until only rounding errors are left, so its numbers already differ between graphics
 * cards and even between two shaders. Some lights therefore show another pattern than without the texture. Its
 * character (size, contrast, movement) is the same.
 *
 * Based on Prime Performance by Codas (MIT license).
 */

import { patchLightFields } from "./light-fields.mjs";
import { replaceCode, stripComments } from "./glsl.mjs";
import { wrapMethod } from "./wrap.mjs";

/** Foundry's random numbers repeat after this many units. */
const PERIOD = 1000;

/** The two functions the texture replaces, as they are in BaseShaderMixin.PRNG and NOISE. */
const RANDOM = `float random(in vec2 uv) {
  uv = mod(uv, 1000.0);
  return fract(dot(uv, vec2(5.23, 2.89) * fract((2.41 * uv.x + 2.27 * uv.y) * 251.19)) * 551.83);
}`;
const NOISE = `float noise(in vec2 uv) {
  const vec2 d = vec2(0.0, 1.0);
  vec2 b = floor(uv);
  vec2 f = smoothstep(vec2(0.), vec2(1.0), fract(uv));
  return mix(
    mix(random(b), random(b + d.yx), f.x),
    mix(random(b + d.xy), random(b + d.yy), f.x),
    f.y
  );
}`;

/** Reads the noise. The position is warped like Foundry's smoothstep, the filter does the rest. */
export const NOISE_SAMPLER = `
uniform sampler2D nphNoise;
float noise(in vec2 uv) {
  vec2 f = fract(uv);
  return texture2D(nphNoise, (floor(uv) + 0.5 + f * f * (3.0 - 2.0 * f)) / ${PERIOD}.0).r;
}`;

/** @type {PIXI.RenderTexture|null} */
let noiseTexture = null;

export const getNoiseTexture = () => noiseTexture;

/**
 * Draw the texture with Foundry's own function.
 * @param {PIXI.Renderer} renderer
 */
function createNoiseTexture(renderer) {
  const texture = PIXI.RenderTexture.create({
    width: PERIOD,
    height: PERIOD,
    resolution: 1,
    format: PIXI.FORMATS.RED,
    type: PIXI.TYPES.HALF_FLOAT,
    wrapMode: PIXI.WRAP_MODES.REPEAT,
    scaleMode: PIXI.SCALE_MODES.LINEAR,
    mipmap: PIXI.MIPMAP_MODES.OFF
  });
  const shader = PIXI.Shader.from(`precision highp float;
    attribute vec2 aVertexPosition;
    void main() { gl_Position = vec4(aVertexPosition, 0.0, 1.0); }`, `precision highp float;
    ${RANDOM}
    void main() { gl_FragColor = vec4(random(floor(gl_FragCoord.xy)), 0.0, 0.0, 1.0); }`);
  const geometry = new PIXI.Geometry().addAttribute("aVertexPosition", [-1, -1, 3, -1, -1, 3], 2);
  const mesh = new PIXI.Mesh(geometry, shader);
  mesh.state.blend = false;
  renderer.render(mesh, { renderTexture: texture, clear: true });
  mesh.destroy();
  return texture;
}

/** @returns {string|null}   The source with the texture read, null if it doesn't use Foundry's noise */
export function patchNoiseSource(source) {
  source = stripComments(source);
  // Order matters: random() must be Foundry's, but stays, as shaders also use it directly
  return replaceCode(source, [[RANDOM, RANDOM], [NOISE, NOISE_SAMPLER]]);
}

/**
 * Let all of Foundry's shaders with this noise read it from the texture. Call this before the
 * first light is drawn.
 * @param {PIXI.Renderer} renderer
 */
export function patchNoise(renderer) {
  // Without float textures the noise would be too coarse
  if ((renderer.context.webGLVersion !== 2) || !renderer.context.extensions.colorBufferFloat) {
    console.warn("niks-performance-hacks | This browser can't draw to float textures, noise textures stay off");
    return;
  }
  const { AbstractBaseShader, ...shaders } = foundry.canvas.rendering.shaders;
  const names = Object.keys(shaders).filter(name => {
    const cls = shaders[name];
    if (!(cls?.prototype instanceof AbstractBaseShader) || !Object.hasOwn(cls, "_createFragmentShader")) return false;
    try {
      return patchNoiseSource(cls._createFragmentShader()) !== null;
    } catch {
      return false; // Needs options, none of these uses this noise
    }
  });
  if (!names.length) return;
  noiseTexture = createNoiseTexture(renderer);

  for (const name of names) {
    wrapMethod(`foundry.canvas.rendering.shaders.${name}._createFragmentShader`, function (wrapped, ...args) {
      const source = wrapped(...args);
      const patched = patchNoiseSource(source);
      return (patched === null) ? source : (patchLightFields(patched) ?? patched);
    });
  }

  wrapMethod("foundry.canvas.rendering.shaders.AbstractBaseShader.create", function (wrapped, ...args) {
    const shader = wrapped(...args);
    if (shader.program.fragmentSrc.includes("sampler2D nphNoise")) shader.uniforms.nphNoise = noiseTexture;
    if (shader.program.fragmentSrc.includes("sampler2D nphFields")) {
      shader.uniforms.nphFields = PIXI.Texture.EMPTY;
      shader.uniforms.nphUseFields = false;
    }
    return shader;
  });
}
