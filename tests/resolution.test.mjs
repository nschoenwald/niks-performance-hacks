import assert from "node:assert/strict";
import { test } from "node:test";
import { limitResolution } from "../scripts/resolution.mjs";

test("the resolution is only ever lowered", () => {
  assert.equal(limitResolution(2, "default"), 2);
  assert.equal(limitResolution(2, "r150"), 1.5);
  assert.equal(limitResolution(1, "r150"), 1);
  assert.equal(limitResolution(1, "r75"), 0.75);
  assert.equal(limitResolution(2, "removed in a later version"), 2);
});
