// The code this module replaces still exists in the local Foundry source. Run this for every new Foundry build.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { findCode, replaceCode, stripComments } from "../scripts/glsl.mjs";

const root = new URL("../../", import.meta.url);
const build = readdirSync(root).filter(name => /^FoundryVTT-Node-14\.\d+$/.test(name))
  .sort((a, b) => a.split(".").at(-1) - b.split(".").at(-1)).at(-1);
const read = path => stripComments(readFileSync(new URL(`${build}/client/canvas/rendering/${path}`, root), "utf8"));
const readModule = name => readFileSync(new URL(`../scripts/${name}.mjs`, import.meta.url), "utf8");

/** Template strings and strings of a module after a marker. */
const template = (code, marker) => code.slice(code.indexOf(marker)).match(/`([^`]*)`/)[1];

test("findCode ignores formatting, but not other code", () => {
  assert.equal(findCode("float a = 1.0 +\n  b;", "float a=1.0+b;"), "float a = 1.0 +\n  b;");
  assert.equal(findCode("float ab = 1.0;", "float a = 1.0;"), null);
  assert.equal(findCode("float a = 1.05;", "float a = 1.0"), null);
});

test("replaceCode replaces everything or nothing", () => {
  assert.equal(replaceCode("a b c", [["a", "$&"], ["c", "d"]]), "$& b d");
  assert.equal(replaceCode("a b c", [["a", "x"], ["missing", "d"]]), null);
});

test(`noise functions of ${build}`, () => {
  const source = read("mixins/base-shader-mixin.mjs");
  const code = readModule("noise-textures");
  for (const name of ["RANDOM", "NOISE"]) assert.ok(findCode(source, template(code, `const ${name} = `)), name);
});

test(`light animations of ${build}`, () => {
  const code = readModule("light-fields");
  const cases = { DISTORTIONS: ["ghost-light", "fairy-light"], FOG: ["fog"] };
  for (const [spec, files] of Object.entries(cases)) {
    const part = code.slice(code.indexOf(`const ${spec} = `));
    const octaves = part.match(/octaves: (\d)/)[1];
    const edit = part.match(/edits: \[\["([^"]+)"/)[1];
    for (const file of files) {
      const source = read(`shaders/lighting/effects/${file}.mjs`);
      assert.ok(findCode(source, template(part, "code: ")), `${file}: code`);
      assert.ok(findCode(source, edit), `${file}: edit`);
      assert.ok(source.includes(`this.FBM(${octaves}, 1.0)`), `${file}: octaves`);
    }
  }
});
