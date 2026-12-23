import assert from "node:assert/strict";
import { test } from "node:test";
import { getSignature, overlaps, ShelfPacker } from "../scripts/sheet.mjs";

const WHITE = {};

const bar = (width, color = 0xFF0000, line = {}) => [{
  shape: { type: 4, x: 0, y: 0, width, height: 8, radius: 3 },
  matrix: null,
  fillStyle: { visible: true, color, alpha: 1, smooth: false, texture: WHITE, shader: null },
  lineStyle: { visible: true, color: 0, alpha: 1, width: 1, alignment: 0.5, cap: "butt", join: "miter", miterLimit: 10,
    scaleMode: "normal", texture: WHITE, shader: null, ...line },
  holes: []
}];

test("the packer never overlaps or leaves the sheet, and stops when it is full", () => {
  const packer = new ShelfPacker(256);
  const placed = [];
  for (let i = 0; i < 1000; i++) {
    const width = 10 + ((i * 37) % 60);
    const height = 5 + ((i * 13) % 20);
    const position = packer.add(width, height);
    if (!position) break;
    const box = { left: position.x, top: position.y, right: position.x + width, bottom: position.y + height };
    assert.ok((box.right <= 256) && (box.bottom <= 256));
    assert.ok(!placed.some(other => overlaps(box, other)));
    placed.push(box);
  }
  assert.ok((placed.length > 50) && (placed.length < 1000));
  assert.equal(packer.add(300, 1), null);
  packer.clear();
  assert.deepEqual(packer.add(10, 10), { x: 0, y: 0 });
});

test("graphics share a signature only if they look the same", () => {
  const signature = getSignature(bar(100), WHITE);
  assert.equal(getSignature(bar(100), WHITE), signature);
  assert.notEqual(getSignature(bar(99), WHITE), signature);
  assert.notEqual(getSignature(bar(100, 0x00FF00), WHITE), signature);
  assert.notEqual(getSignature(bar(100, 0xFF0000, { width: 2 }), WHITE), signature);
  assert.notEqual(getSignature([...bar(100), ...bar(50)], WHITE), signature);
});

test("textures, dashes and lines that don't scale have no signature", () => {
  assert.equal(getSignature(bar(100, 0xFF0000, { texture: {} }), WHITE), null);
  assert.equal(getSignature(bar(100, 0xFF0000, { shader: {} }), WHITE), null);
  assert.equal(getSignature(bar(100, 0xFF0000, { scaleMode: "none" }), WHITE), null);
});
