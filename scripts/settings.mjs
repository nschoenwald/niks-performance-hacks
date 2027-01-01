// All settings are stored per browser: what helps depends on the computer.

import { MOD_ID } from "./constants.mjs";
import { ProfilerWindow } from "./profiler-window.mjs";
import { RENDER_SCALES } from "./resolution.mjs";

export const getSetting = key => game.settings.get(MOD_ID, key);

/** @param {Record<string, (value: boolean) => void>} onChange   Callbacks by setting. Settings without one need a reload. */
export function registerSettings(onChange) {
  game.settings.register(MOD_ID, "renderScale", {
    name: "NPH.Settings.renderScale.Name",
    hint: "NPH.Settings.renderScale.Hint",
    scope: "client",
    config: true,
    type: String,
    choices: Object.fromEntries(Object.keys(RENDER_SCALES)
      .map(key => [key, `NPH.Settings.renderScale.Choices.${key}`])),
    default: "p100",
    requiresReload: true
  });
  for (const key of ["noiseTextures", "lightFields", "tokenOverlays", "wallSprites", "emptyLayers"]) {
    game.settings.register(MOD_ID, key, {
      name: `NPH.Settings.${key}.Name`,
      hint: `NPH.Settings.${key}.Hint`,
      scope: "client",
      config: true,
      type: Boolean,
      default: true,
      requiresReload: !onChange[key],
      onChange: onChange[key]
    });
  }
  game.settings.registerMenu(MOD_ID, "profiler", {
    name: "NPH.Profiler.Title",
    label: "NPH.Profiler.Open",
    hint: "NPH.Profiler.Hint",
    icon: "fa-solid fa-gauge-high",
    type: ProfilerWindow,
    restricted: false
  });
}
