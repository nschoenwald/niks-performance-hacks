/*
 * Foundry draws the layer for darkness sources into a texture as large as the screen and copies that to the canvas, in
 * every frame, even if the scene has no darkness sources.
 */

import { wrapMethod } from "./wrap.mjs";

let enabled = false;

/** Whether the layer has nothing to draw. Filters of other modules may draw something on their own. */
const isEmpty = layer => !layer.children.length && (layer.filters?.length === 1) && (layer.filters[0] === layer.filter);

export function patchEmptyLayers() {
  wrapMethod("foundry.canvas.layers.CanvasDarknessEffects.prototype.render", function (wrapped, ...args) {
    if (!enabled || !isEmpty(this)) wrapped(...args);
  }, "MIXED");
}

export function setEmptyLayers(value) {
  enabled = value;
}
