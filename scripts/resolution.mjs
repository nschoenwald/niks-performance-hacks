/*
 * Foundry draws the canvas with all pixels of the screen, or with one pixel per CSS pixel (its Pixel Ratio Resolution
 * Scaling setting). This draws a part of that. The browser stretches the canvas to the size of the window.
 */

import { MOD_ID } from "./constants.mjs";

/** Share of Foundry's resolution, per side, by value of the setting. */
export const RENDER_SCALES = { p100: 1, p85: 0.85, p75: 0.75, p60: 0.6, p50: 0.5 };

/** The "resolution" setting of 14.2: at most this many pixels per CSS pixel. */
const OLD_LIMITS = { r150: 1.5, r125: 1.25, r100: 1, r75: 0.75 };

/** What the canvas was created with. Changing the setting needs a reload. */
let appliedScale = 1;

export const getScale = value => RENDER_SCALES[value] ?? 1;

/** The value closest to what a choice of 14.2 did on this screen. */
export function convertOldLimit(resolution, oldValue) {
  const scale = Math.min(1, (OLD_LIMITS[oldValue] ?? Infinity) / resolution);
  const distance = key => Math.abs(RENDER_SCALES[key] - scale);
  return Object.keys(RENDER_SCALES).reduce((best, key) => (distance(key) < distance(best) ? key : best));
}

/** Replace a choice made in 14.2, once. Needs Foundry's resolution, so it can't run before `canvasConfig`. */
function migrate(resolution) {
  const storage = game.settings.storage.get("client");
  const oldKey = `${MOD_ID}.resolution`;
  const stored = storage.getItem(oldKey);
  if (stored === null) return;
  // Stored as JSON, e.g. "r150" with the quotes
  const oldValue = stored.replaceAll("\"", "");
  // Client settings are written before the promise resolves
  if (oldValue in OLD_LIMITS) game.settings.set(MOD_ID, "renderScale", convertOldLimit(resolution, oldValue));
  storage.removeItem(oldKey);
}

/** Lower the resolution Foundry is about to create the canvas with. */
export function applyRenderScale(config) {
  migrate(config.resolution);
  appliedScale = getScale(game.settings.get(MOD_ID, "renderScale"));
  config.resolution *= appliedScale;
}

/** Pixels of the canvas right now, and their share of Foundry's resolution in percent. */
export function getCanvasPixels() {
  const { width, height } = canvas.app.renderer;
  return { width, height, percent: Math.round(appliedScale * 100) };
}
