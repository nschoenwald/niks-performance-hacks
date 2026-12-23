import { MOD_ID } from "./constants.mjs";
import { setLightFields } from "./light-fields.mjs";
import { patchNoise } from "./noise-textures.mjs";
import { profiler } from "./profiler.mjs";
import { ProfilerWindow } from "./profiler-window.mjs";
import { getSetting, registerSettings } from "./settings.mjs";
import { patchWalls, setWallSprites } from "./wall-sprites.mjs";

const CONFLICT_ID = "fvtt-perf-optim";

Hooks.once("init", () => {
  if (game.modules.get(CONFLICT_ID)?.active) {
    Hooks.once("ready", () => ui.notifications.warn("NPH.Conflict", { localize: true, permanent: true }));
    return;
  }

  registerSettings({ lightFields: setLightFields, wallSprites: setWallSprites });

  game.modules.get(MOD_ID).api = {
    profiler: {
      open: () => ProfilerWindow.open(),
      close: () => ProfilerWindow.close(),
      /** The current averages as a Markdown table. */
      snapshot: () => profiler.snapshot()
    }
  };

  Hooks.once("setup", () => {
    patchWalls();
    setWallSprites(getSetting("wallSprites"));
  });

  // The first canvasInit is before any light creates its shaders
  Hooks.once("canvasInit", () => {
    if (!getSetting("noiseTextures")) return;
    patchNoise(canvas.app.renderer);
    setLightFields(getSetting("lightFields"));
  });
});
