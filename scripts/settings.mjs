// All settings are stored per browser: what helps depends on the computer.

import { MOD_ID } from "./constants.mjs";
import { ProfilerWindow } from "./profiler-window.mjs";
import { RESOLUTIONS } from "./resolution.mjs";

export const getSetting = key => game.settings.get(MOD_ID, key);

/** @param {Record<string, (value: boolean) => void>} onChange   Callbacks by setting. Settings without one need a reload. */
export function registerSettings(onChange) {
  game.settings.register(MOD_ID, "resolution", {
    name: "NPH.Settings.resolution.Name",
    hint: "NPH.Settings.resolution.Hint",
    scope: "client",
    config: true,
    type: String,
    choices: Object.fromEntries(["default", ...Object.keys(RESOLUTIONS)]
      .map(key => [key, `NPH.Settings.resolution.Choices.${key}`])),
    default: "default",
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

  // Foundry lists menus above all settings
  Hooks.on("renderSettingsConfig", (app, element) => {
    const entry = element.querySelector(`[data-key="${MOD_ID}.profiler"]`)?.closest(".form-group");
    entry?.parentElement.append(entry);
  });
}
