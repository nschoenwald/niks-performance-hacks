/*
 * Foundry draws every wall as two vector graphics, a line and its end points, and the graphics card gets each of
 * them on its own. This draws them as sprites that share three small textures, so PIXI can send thousands of walls at
 * once. The textures don't depend on the grid size or the UI scale: only the size of the sprites does.
 *
 * The idea is from Prime Performance by Codas (MIT license).
 */

import { wrapMethod } from "./wrap.mjs";

/** Side of the end point textures in pixels. Foundry never shows them larger than a few dozen. */
const POINT_SIZE = 128;

/** Radius of the end points including their outline, in the texture. Leaves a margin for smooth edges. */
const POINT_RADIUS = 56;

/** Radius of the end points in line widths, as in Wall#_refreshEndpoints. The outline adds half a line width. */
const RADIUS = { normal: 3, large: 4 };

let enabled = false;

let textures = null;

/** @type {WeakMap<Wall, {line: PIXI.Sprite, points: PIXI.Sprite[]}>} */
const sprites = new WeakMap();

function createTexture(width, height, draw) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  draw(element.getContext("2d"));
  return PIXI.Texture.from(element, { mipmap: PIXI.MIPMAP_MODES.ON, scaleMode: PIXI.SCALE_MODES.LINEAR });
}

/** White with a black outline: the tint only colors the white part. */
function getTextures() {
  if (textures) return textures;
  const createPoint = radius => createTexture(POINT_SIZE, POINT_SIZE, context => {
    const lineWidth = POINT_RADIUS / (radius + 0.5);
    context.beginPath();
    context.arc(POINT_SIZE / 2, POINT_SIZE / 2, radius * lineWidth, 0, 2 * Math.PI);
    context.fillStyle = "white";
    context.fill();
    context.lineWidth = lineWidth;
    context.strokeStyle = "black";
    context.stroke();
  });
  textures = {
    line: createTexture(48, 48, context => {
      context.fillStyle = "black";
      context.fillRect(0, 0, 48, 48);
      context.fillStyle = "white";
      context.fillRect(0, 16, 48, 16);
    }),
    normal: createPoint(RADIUS.normal),
    large: createPoint(RADIUS.large)
  };
  return textures;
}

function getSprites(wall) {
  const existing = sprites.get(wall);
  // Drawing the wall again destroys its children
  if (existing && !existing.line.destroyed && (existing.line.parent === wall.line)) return existing;
  const create = (parent, texture) => {
    const sprite = parent.addChild(new PIXI.Sprite(texture));
    sprite.anchor.set(0.5, 0.5);
    sprite.eventMode = "none";
    return sprite;
  };
  const { line, normal } = getTextures();
  const entry = {
    line: create(wall.line, line),
    points: [create(wall.endpoints, normal), create(wall.endpoints, normal)]
  };
  sprites.set(wall, entry);
  return entry;
}

function removeSprites(wall) {
  const entry = sprites.get(wall);
  if (!entry) return;
  for (const sprite of [entry.line, ...entry.points]) if (!sprite.destroyed) sprite.destroy();
  if (wall.endpoints && !wall.endpoints.destroyed) wall.endpoints.hitArea = null;
  sprites.delete(wall);
}

/** Wall.#getLineWidth */
const getLineWidth = () => 2 * canvas.dimensions.uiScale;

function refreshLine(wall) {
  wall.line.clear();
  const [x0, y0, x1, y1] = wall.document.c;
  const { line } = getSprites(wall);
  line.position.set((x0 + x1) / 2, (y0 + y1) / 2);
  line.rotation = Math.atan2(y1 - y0, x1 - x0);
  line.width = Math.hypot(x1 - x0, y1 - y0);
  line.height = getLineWidth() * 3;
  line.tint = wall._getWallColor();
}

function refreshEndpoints(wall) {
  wall.endpoints.clear();
  const [x0, y0, x1, y1] = wall.document.c;
  const { points } = getSprites(wall);
  const size = (wall.hover || wall.layer.highlightObjects) ? "large" : "normal";
  const lineWidth = getLineWidth();
  const radius = RADIUS[size] * lineWidth;
  points[0].position.set(x0, y0);
  points[1].position.set(x1, y1);
  for (const point of points) {
    point.texture = getTextures()[size];
    point.width = point.height = (radius + (lineWidth / 2)) * POINT_SIZE / POINT_RADIUS;
    point.tint = wall._getWallColor();
  }
  // The mouse reacts to the circles without their outline, as with Foundry's graphics
  wall.endpoints.hitArea = {
    contains: (x, y) => (Math.hypot(x - x0, y - y0) <= radius) || (Math.hypot(x - x1, y - y1) <= radius)
  };
}

/** Foundry's methods still run: they also move the door control and set the area that reacts to the mouse. */
export function patchWalls() {
  wrapMethod("foundry.canvas.placeables.Wall.prototype._refreshLine", function (wrapped, ...args) {
    wrapped(...args);
    if (enabled) refreshLine(this);
  });
  wrapMethod("foundry.canvas.placeables.Wall.prototype._refreshEndpoints", function (wrapped, ...args) {
    wrapped(...args);
    if (enabled) refreshEndpoints(this);
  });
}

/** Switch the sprites, also for walls that are already drawn. */
export function setWallSprites(value) {
  enabled = value;
  if (!canvas?.ready) return;
  for (const wall of [...canvas.walls.placeables, ...(canvas.walls.preview?.children ?? [])]) {
    if (!enabled) removeSprites(wall);
    wall.renderFlags.set({ refreshLine: true, refreshEndpoints: true });
  }
}
