import { MOD_ID } from "./constants.mjs";

/**
 * Wrap a method given by its global path ("foundry.canvas.placeables.Wall.prototype._refreshLine").
 * Uses libWrapper when it is active, otherwise wraps the method directly. `fn(wrapped, ...args)` is called with
 * the instance as `this`.
 * @param {string} path
 * @param {Function} fn
 * @param {"WRAPPER"|"MIXED"} [type]   WRAPPER always calls the wrapped method, MIXED may handle a call on its own.
 */
export function wrapMethod(path, fn, type = "WRAPPER") {
  if (game.modules.get("lib-wrapper")?.active && globalThis.libWrapper) {
    globalThis.libWrapper.register(MOD_ID, path, fn, type);
    return;
  }
  const index = path.lastIndexOf(".");
  const owner = foundry.utils.getProperty(globalThis, path.slice(0, index));
  const method = path.slice(index + 1);
  const original = owner[method];
  owner[method] = function (...args) {
    return fn.call(this, original.bind(this), ...args);
  };
}
