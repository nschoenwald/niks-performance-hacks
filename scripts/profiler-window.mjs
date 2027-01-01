import { profiler } from "./profiler.mjs";
import { getCanvasPixels } from "./resolution.mjs";

const { ApplicationV2 } = foundry.applications.api;

/** Shows the profiler's averages. The profiler runs while this window is open. */
export class ProfilerWindow extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "nph-profiler",
    window: { title: "NPH.Profiler.Title", icon: "fa-solid fa-gauge-high", resizable: true },
    position: { width: 380 },
    actions: { copy: ProfilerWindow.#onCopy }
  };

  /** Milliseconds between two updates of the numbers. */
  static #INTERVAL = 500;

  #interval = null;

  static open() {
    return new this().render({ force: true });
  }

  static async close() {
    await foundry.applications.instances.get(this.DEFAULT_OPTIONS.id)?.close();
  }

  static async #onCopy() {
    const text = profiler.snapshot();
    if (!text) return;
    await game.clipboard.copyPlainText(text);
    ui.notifications.info("NPH.Profiler.Copied", { localize: true });
  }

  /** @override */
  async _renderHTML() {
    profiler.start();
    const content = document.createElement("div");
    const hint = document.createElement("p");
    hint.className = "hint";
    if (!profiler.active) hint.textContent = game.i18n.localize("NPH.Profiler.NoCanvas");
    else hint.textContent = game.i18n.localize(profiler.hasGpu ? "NPH.Profiler.Explain" : "NPH.Profiler.NoGpu");
    content.append(hint);
    if (!profiler.active) return content;

    const pixels = document.createElement("p");
    pixels.dataset.pixels = "";
    const table = document.createElement("table");
    const head = table.createTHead().insertRow();
    for (const key of ["Layer", "Gpu", "Cpu"]) {
      const cell = document.createElement("th");
      cell.textContent = game.i18n.localize(`NPH.Profiler.${key}`);
      cell.style.textAlign = (key === "Layer") ? "start" : "end";
      head.append(cell);
    }
    table.createTBody();
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = "copy";
    button.textContent = game.i18n.localize("NPH.Profiler.Copy");
    content.append(pixels, table, button);
    return content;
  }

  /** @override */
  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    clearInterval(this.#interval);
    if (!profiler.active) return;
    this.#update();
    this.#interval = setInterval(() => this.#update(), ProfilerWindow.#INTERVAL);
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    clearInterval(this.#interval);
    profiler.stop();
  }

  #update() {
    const body = this.element?.querySelector("tbody");
    if (!body) return;
    // The window can be resized
    this.element.querySelector("[data-pixels]").textContent = game.i18n.format("NPH.Profiler.Pixels", getCanvasPixels());
    const format = value => value?.toFixed(2) ?? "–";
    body.replaceChildren(...profiler.getRows().map(({ key, gpu, cpu }) => {
      const row = document.createElement("tr");
      for (const text of [game.i18n.localize(`NPH.Layers.${key}`), format(gpu), format(cpu)]) {
        const cell = row.insertCell();
        cell.textContent = text;
        if (row.cells.length > 1) {
          cell.style.textAlign = "end";
          cell.style.fontVariantNumeric = "tabular-nums";
        }
      }
      return row;
    }));
  }
}
