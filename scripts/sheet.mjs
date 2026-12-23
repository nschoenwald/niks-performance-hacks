// Helpers of token-overlays.mjs that don't need Foundry's canvas.

/** Places rectangles in rows on a square sheet. */
export class ShelfPacker {
  #x = 0;

  #y = 0;

  #rowHeight = 0;

  constructor(size) {
    this.size = size;
  }

  /** @returns {{x: number, y: number}|null}   null if there is no room left */
  add(width, height) {
    if (width > this.size) return null;
    if (this.#x + width > this.size) {
      this.#y += this.#rowHeight;
      this.#x = this.#rowHeight = 0;
    }
    if (this.#y + height > this.size) return null;
    const position = { x: this.#x, y: this.#y };
    this.#x += width;
    this.#rowHeight = Math.max(this.#rowHeight, height);
    return position;
  }

  clear() {
    this.#x = this.#y = this.#rowHeight = 0;
  }
}

const describeShape = ({ type, points, x, y, width, height, radius, closeStroke }) =>
  [type, x, y, width, height, radius, closeStroke, points?.join(" ")];

const describeMatrix = matrix => (matrix ? [matrix.a, matrix.b, matrix.c, matrix.d, matrix.tx, matrix.ty] : 0);

/**
 * A text that is the same for graphics that look the same.
 * @param {object[]} graphicsData   geometry.graphicsData of a PIXI.Graphics
 * @param {object} white            PIXI.Texture.WHITE, the texture of plain colors
 * @returns {string|null}           null if the graphics use something that is not covered, e.g. textures or dashes
 */
export function getSignature(graphicsData, white) {
  const parts = [];
  for (const { shape, matrix, fillStyle, lineStyle, holes } of graphicsData) {
    for (const style of [fillStyle, lineStyle]) {
      if (style?.visible && ((style.texture && (style.texture !== white)) || style.shader)) return null;
    }
    if (lineStyle?.visible && ((lineStyle.scaleMode ?? "normal") !== "normal")) return null;
    parts.push([
      describeShape(shape),
      describeMatrix(matrix),
      fillStyle?.visible ? [fillStyle.color, fillStyle.alpha, fillStyle.smooth] : 0,
      lineStyle?.visible ? [lineStyle.color, lineStyle.alpha, lineStyle.width, lineStyle.alignment, lineStyle.cap,
        lineStyle.join, lineStyle.miterLimit] : 0,
      (holes ?? []).map(hole => [describeShape(hole.shape), describeMatrix(hole.matrix)])
    ]);
  }
  return JSON.stringify(parts);
}

/** Whether two bounds ({left, right, top, bottom}) overlap. */
export const overlaps = (a, b) => (a.left < b.right) && (a.right > b.left) && (a.top < b.bottom) && (a.bottom > b.top);
