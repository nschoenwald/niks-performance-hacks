// English and German have the same keys and placeholders, and every key used in the scripts exists
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const url = path => new URL(path, import.meta.url);
const flatten = (data, prefix = "") => Object.entries(data).flatMap(([key, value]) =>
  (typeof value === "string") ? [[prefix + key, value]] : flatten(value, `${prefix}${key}.`));
const [en, de] = ["en", "de"].map(lang => new Map(flatten(JSON.parse(readFileSync(url(`../lang/${lang}.json`), "utf8")))));
const placeholders = text => (text.match(/\{\w+\}/g) ?? []).sort();

test("English and German match", () => {
  assert.deepEqual([...de.keys()].sort(), [...en.keys()].sort());
  for (const [key, text] of en) assert.deepEqual(placeholders(de.get(key)), placeholders(text), key);
});

test("all used keys exist, all existing keys are used", () => {
  const code = readdirSync(url("../scripts")).map(file => readFileSync(url(`../scripts/${file}`), "utf8")).join("\n");
  const patterns = [...code.matchAll(/["`](NPH\.[^"`]+)["`]/g)].map(([, key]) =>
    new RegExp(`^${key.replaceAll(".", "\\.").replace(/\$\{[^}]+(\}\w*\])?\}?/g, "\\w+")}$`));
  assert.ok(patterns.length > 10);
  for (const pattern of patterns) assert.ok([...en.keys()].some(key => pattern.test(key)), `${pattern}`);
  for (const key of en.keys()) assert.ok(patterns.some(pattern => pattern.test(key)), key);
});
