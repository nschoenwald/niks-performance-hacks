/*
 * Bars, borders, target marks and the background of the effect icons are vector graphics, and the graphics card gets
 * each of them on its own. This keeps images of them on one shared sheet. PIXI can then draw them together with the
 * names and icons of many tokens. Graphics that look the same share an image.
 *
 * Before a token's overlay, Foundry erases everything below the token from the interface (Token#voidMesh). Switching
 * between erasing and drawing costs as much again, so tokens that don't touch the overlay of an earlier token are
 * erased together first.
 *
 * Foundry's graphics stay in place and are used whenever there is no image (yet), e.g. while a bar is animated. So this
 * works with everything that draws into them, such as the hit point bar of the D&D 5e system.
 *
 * The idea is from Prime Performance by Codas (MIT license).
 */

import { getSignature, overlaps, ShelfPacker } from "./sheet.mjs";

/** Side of the sheet in pixels. */
const SHEET_SIZE = 2048;

/** Images larger than this would fill the sheet too quickly. */
const MAX_IMAGE_SIZE = 512;

/** Empty pixels around each image, for the texture filter. */
const MARGIN = 2;

/** Images are drawn in steps of 2, so at up to twice the size on the screen. Zoomed in further, Foundry's graphics are used. */
const MIN_SCALE = 0.25;
const MAX_SCALE = 4;

/** Frames without a change before graphics get an image. */
const STABLE_FRAMES = 3;

/** Images drawn per frame at most, so a new scene doesn't stutter. */
const IMAGES_PER_FRAME = 20;

/** Frames before a full sheet may be started again. Until then what doesn't fit is drawn by Foundry. */
const CLEAR_INTERVAL = 300;

const INDICES = new Uint16Array([0, 1, 2, 0, 2, 3]);

let enabled = false;
let ticking = false;
let frame = 0;

/** @type {{texture: PIXI.RenderTexture, packer: ShelfPacker, images: Map<string, object>, clearedAt: number, context: number}|null} */
let sheet = null;

/** What is known about each graphics object, with its image and the batch element that draws it. */
const states = new WeakMap();

/** Tokens whose area was already erased in this frame. */
const erased = new Set();

/* -------------------------------------------- */
/*  Images                                      */
/* -------------------------------------------- */

function createSheet(renderer) {
  sheet = {
    texture: PIXI.RenderTexture.create({ width: SHEET_SIZE, height: SHEET_SIZE, resolution: 1,
      scaleMode: PIXI.SCALE_MODES.LINEAR, mipmap: PIXI.MIPMAP_MODES.OFF, multisample: PIXI.MSAA_QUALITY.NONE }),
    packer: new ShelfPacker(SHEET_SIZE),
    images: new Map(),
    clearedAt: -Infinity
  };
  clearSheet(renderer);
}

function clearSheet(renderer) {
  for (const image of sheet.images.values()) image.valid = false;
  sheet.images.clear();
  sheet.packer.clear();
  sheet.clearedAt = frame;
  sheet.context = renderer.CONTEXT_UID;
  renderer.renderTexture.bind(sheet.texture);
  renderer.renderTexture.clear([0, 0, 0, 0]);
  renderer.renderTexture.bind(null);
}

/** Draw the graphics on the sheet. */
function createImage(renderer, graphics, key, scale) {
  const { minX, minY, maxX, maxY } = graphics.geometry.bounds;
  // One more pixel on each side for smooth edges
  const imageWidth = Math.ceil((maxX - minX) * scale) + 2;
  const imageHeight = Math.ceil((maxY - minY) * scale) + 2;
  const image = { valid: false, scale, x: minX - (1 / scale), y: minY - (1 / scale), width: imageWidth / scale,
    height: imageHeight / scale, uvs: null };
  if (Math.max(imageWidth, imageHeight) > MAX_IMAGE_SIZE) {
    sheet.images.set(key, image);
    return image;
  }
  const position = sheet.packer.add(imageWidth + (2 * MARGIN), imageHeight + (2 * MARGIN));
  if (!position) return null;
  const left = position.x + MARGIN;
  const top = position.y + MARGIN;

  // A second object with the same geometry: the token's own one keeps its transform
  const stamp = new PIXI.Graphics(graphics.geometry);
  stamp.scale.set(scale);
  stamp.position.set(left - (image.x * scale), top - (image.y * scale));
  renderer.render(stamp, { renderTexture: sheet.texture, clear: false });
  stamp.destroy();

  const [u0, v0, u1, v1] = [left, top, left + imageWidth, top + imageHeight].map(value => value / SHEET_SIZE);
  image.uvs = new Float32Array([u0, v0, u1, v0, u1, v1, u0, v1]);
  image.valid = true;
  sheet.images.set(key, image);
  return image;
}

/** The size on the sheet for the current zoom, null when zoomed in too far. */
function getImageScale(renderer) {
  const scale = 2 ** Math.ceil(Math.log2(canvas.stage.scale.x * renderer.resolution));
  return (scale <= MAX_SCALE) ? Math.max(scale, MIN_SCALE) : null;
}

/** The graphics of a token that can get an image. */
function* getGraphics(token) {
  for (const object of [token.border, token.targetArrows, token.targetPips, ...(token.bars?.children ?? []),
    ...(token.effects?.children ?? [])]) {
    if ((object instanceof PIXI.Graphics) && !object.destroyed) yield object;
  }
}

/** Before a frame is drawn: find out which graphics changed, and draw missing images. */
function update() {
  if (!enabled || !canvas.ready || !canvas.tokens?.objects) return;
  frame++;
  const { renderer } = canvas.app;
  if (renderer.context.isLost) return;
  patchObjects(canvas.tokens.objects);
  const scale = getImageScale(renderer);
  if (!sheet) createSheet(renderer);
  else if (sheet.context !== renderer.CONTEXT_UID) clearSheet(renderer);

  let count = 0;
  let full = false;
  for (const token of canvas.tokens.objects.children) {
    if (!token.visible || !token.renderable) continue;
    for (const graphics of getGraphics(token)) {
      if (!graphics.visible || !graphics.parent.visible) continue;
      const state = patchGraphics(graphics);
      if (!state) continue;
      graphics.finishPoly();
      const { dirty, graphicsData } = graphics.geometry;
      if (state.dirty !== dirty) {
        state.dirty = dirty;
        state.changedAt = frame;
        state.image = null;
        state.signature = graphicsData.length ? getSignature(graphicsData, PIXI.Texture.WHITE) : null;
      }
      if (!state.signature || !scale || (state.image?.valid && (state.image.scale === scale))) continue;
      const key = `${scale}|${state.signature}`;
      let image = sheet.images.get(key);
      if (!image && !full && (frame - state.changedAt >= STABLE_FRAMES) && (count < IMAGES_PER_FRAME)) {
        image = createImage(renderer, graphics, key, scale);
        if (image) count++;
        else full = true;
      }
      // Until then an image for another zoom is good enough
      if (image) state.image = image;
    }
  }
  if (full && (frame - sheet.clearedAt > CLEAR_INTERVAL)) clearSheet(renderer);
}

/* -------------------------------------------- */
/*  Drawing                                     */
/* -------------------------------------------- */

function patchGraphics(graphics) {
  const existing = states.get(graphics);
  if (existing) return existing;
  // Another module draws these itself
  if (Object.hasOwn(graphics, "_render")) return null;
  const state = {
    dirty: null, changedAt: 0, signature: null, image: null,
    element: { vertexData: new Float32Array(8), indices: INDICES, uvs: null, _texture: null, worldAlpha: 1,
      _tintRGB: 0xFFFFFF, blendMode: PIXI.BLEND_MODES.NORMAL }
  };
  states.set(graphics, state);
  graphics._render = function (renderer) {
    if (!enabled || !drawImage(renderer, this, state)) Object.getPrototypeOf(this)._render.call(this, renderer);
  };
  return state;
}

/** @returns {boolean}   False if Foundry has to draw the graphics */
function drawImage(renderer, graphics, { image, dirty, element }) {
  if (!image?.valid || (dirty !== graphics.geometry.dirty) || !renderer.objectRenderer.renderingToScreen
    || (canvas.stage.scale.x * renderer.resolution > MAX_SCALE)) return false;
  const { a, b, c, d, tx, ty } = graphics.transform.worldTransform;
  const { vertexData } = element;
  const right = image.x + image.width;
  const bottom = image.y + image.height;
  vertexData[0] = (a * image.x) + (c * image.y) + tx;
  vertexData[1] = (b * image.x) + (d * image.y) + ty;
  vertexData[2] = (a * right) + (c * image.y) + tx;
  vertexData[3] = (b * right) + (d * image.y) + ty;
  vertexData[4] = (a * right) + (c * bottom) + tx;
  vertexData[5] = (b * right) + (d * bottom) + ty;
  vertexData[6] = (a * image.x) + (c * bottom) + tx;
  vertexData[7] = (b * image.x) + (d * bottom) + ty;
  element.uvs = image.uvs;
  element._texture = sheet.texture;
  element.worldAlpha = graphics.worldAlpha;
  element._tintRGB = PIXI.Color.shared.setValue(graphics.tint).toLittleEndianNumber();
  element.blendMode = graphics.blendMode;
  const { batch } = renderer.plugins;
  renderer.batch.setObjectRenderer(batch);
  batch.render(element);
  return true;
}

/** Foundry creates the container again with every scene. */
function patchObjects(objects) {
  if (states.has(objects) || Object.hasOwn(objects, "render")) return;
  states.set(objects, true);
  objects.render = function (renderer) {
    if (enabled && this.visible && this.renderable && (this.worldAlpha > 0) && !this.cullable && !this._mask
      && !this.filters?.length) eraseTokens(renderer, this.children);
    try {
      Object.getPrototypeOf(this).render.call(this, renderer);
    } finally {
      erased.clear();
    }
  };
}

/** Erase the areas of all tokens that can go first, in the order of the tokens. */
function eraseTokens(renderer, children) {
  const { screen } = renderer;
  const overlays = [];
  for (const token of children) {
    if (!token.visible || !token.renderable || (token.worldAlpha <= 0)) continue;
    const overlay = token.getBounds(true);
    if (canEraseFirst(token)) {
      const area = token.mesh.getBounds(true);
      if (!overlays.some(other => overlaps(area, other))) {
        if (overlaps(area, screen)) token.voidMesh.render(renderer);
        erased.add(token);
      }
    }
    if (overlaps(overlay, screen)) overlays.push(overlay.clone());
  }
}

function canEraseFirst(token) {
  const { voidMesh, mesh } = token;
  if (!voidMesh || !mesh || token._mask || token.filters?.length || mesh._mask || mesh.filters?.length) return false;
  if (!states.has(voidMesh)) {
    const { render } = voidMesh;
    states.set(voidMesh, true);
    voidMesh.render = function (...args) {
      if (!erased.has(token)) render.apply(this, args);
    };
  }
  // The border, the turn marker and other things below the void are partly erased by it
  for (const child of token.children) {
    if (child === voidMesh) return true;
    if (child.visible && child.renderable) return false;
  }
  return false;
}

/** Switch the images and the early erasing. Foundry's own graphics are always up to date, so this works at any time. */
export function setTokenOverlays(value) {
  enabled = value;
  if (!enabled) {
    if (!sheet) return;
    for (const image of sheet.images.values()) image.valid = false;
    sheet.texture.destroy(true);
    sheet = null;
    return;
  }
  if (ticking || !canvas.app) return;
  ticking = true;
  // After animations and refreshes, right before the canvas is drawn
  canvas.app.ticker.add(update, undefined, PIXI.UPDATE_PRIORITY.LOW + 0.5);
}
