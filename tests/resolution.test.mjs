import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { applyRenderScale, convertOldLimit, getCanvasPixels, getScale } from "../scripts/resolution.mjs";

const ID = "niks-performance-hacks";

/** Client settings as Foundry stores them: JSON strings. */
function mockSettings(stored) {
  const items = new Map(Object.entries(stored).map(([key, value]) => [`${ID}.${key}`, JSON.stringify(value)]));
  const storage = { getItem: key => items.get(key) ?? null, removeItem: key => items.delete(key) };
  globalThis.game = {
    settings: {
      storage: new Map([["client", storage]]),
      get: (id, key) => JSON.parse(items.get(`${id}.${key}`) ?? "\"p100\""),
      set: async (id, key, value) => items.set(`${id}.${key}`, JSON.stringify(value))
    }
  };
  return items;
}

afterEach(() => {
  delete globalThis.game;
  delete globalThis.canvas;
});

test("unknown values keep Foundry's resolution", () => {
  assert.equal(getScale("p75"), 0.75);
  assert.equal(getScale("removed in a later version"), 1);
});

test("old limits become the closest percentage on this screen", () => {
  const convert = resolution => ["r150", "r125", "r100", "r75"].map(value => convertOldLimit(resolution, value));
  assert.deepEqual(convert(2), ["p75", "p60", "p50", "p50"]);
  assert.deepEqual(convert(1.5), ["p100", "p85", "p60", "p50"]);
  assert.deepEqual(convert(1), ["p100", "p100", "p100", "p75"]);
  assert.equal(convertOldLimit(2, "default"), "p100");
});

test("every step lowers the resolution on every screen", () => {
  for (const resolution of [1, 1.25, 2]) {
    mockSettings({ renderScale: "p75" });
    const config = { resolution };
    applyRenderScale(config);
    assert.equal(config.resolution, resolution * 0.75);
  }
});

test("an old choice is converted once and used right away", () => {
  const items = mockSettings({ resolution: "r150" });
  const config = { resolution: 2 };
  applyRenderScale(config);
  assert.equal(config.resolution, 1.5);
  assert.deepEqual([...items], [[`${ID}.renderScale`, "\"p75\""]]);

  globalThis.canvas = { app: { renderer: { width: 2592, height: 1232 } } };
  assert.deepEqual(getCanvasPixels(), { width: 2592, height: 1232, percent: 75 });
});

test("the old default is only removed", () => {
  const items = mockSettings({ resolution: "default" });
  const config = { resolution: 2 };
  applyRenderScale(config);
  assert.equal(config.resolution, 2);
  assert.equal(items.size, 0);
});
