// Measures how long the canvas layers take to draw. Frames alternate: one measures every layer, the next one the
// whole canvas, because WebGL allows only one running timer query at a time.

import { getCanvasPixels } from "./resolution.mjs";

/** Samples kept per row, about two seconds at 60 FPS. */
const WINDOW = 60;

/** Queries waiting for their result. A browser that never answers must not pile them up. */
const MAX_PENDING = 256;

const TOTAL = "canvas";

/** The row of light-fields.mjs, which draws before the layers. */
export const LIGHT_FIELDS = "lightFields";

/** The measured layers. None of them contains another one. */
const LAYERS = {
  primary: () => canvas.primary,
  background: () => canvas.effects.background,
  illumination: () => canvas.effects.illumination,
  coloration: () => canvas.effects.coloration,
  darkness: () => canvas.effects.darkness,
  visibility: () => canvas.visibility,
  grid: () => canvas.interface.grid,
  regions: () => canvas.regions,
  tiles: () => canvas.tiles,
  drawings: () => canvas.drawings,
  walls: () => canvas.walls,
  tokens: () => canvas.tokens,
  lighting: () => canvas.lighting,
  sounds: () => canvas.sounds,
  notes: () => canvas.notes,
  controls: () => canvas.controls
};

/** The timer query extension. Firefox has the older name with its own methods, and only with a hidden setting. */
function getTimer(gl) {
  if (typeof gl.createQuery !== "function") return null;
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  if (ext) {
    return {
      disjoint: () => gl.getParameter(ext.GPU_DISJOINT_EXT),
      create: () => gl.createQuery(),
      delete: query => gl.deleteQuery(query),
      begin: query => gl.beginQuery(ext.TIME_ELAPSED_EXT, query),
      end: () => gl.endQuery(ext.TIME_ELAPSED_EXT),
      isReady: query => gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE),
      result: query => gl.getQueryParameter(query, gl.QUERY_RESULT)
    };
  }
  const old = gl.getExtension("EXT_disjoint_timer_query");
  if (!old) return null;
  return {
    disjoint: () => gl.getParameter(old.GPU_DISJOINT_EXT),
    create: () => old.createQueryEXT(),
    delete: query => old.deleteQueryEXT(query),
    begin: query => old.beginQueryEXT(old.TIME_ELAPSED_EXT, query),
    end: () => old.endQueryEXT(old.TIME_ELAPSED_EXT),
    isReady: query => old.getQueryObjectEXT(query, old.QUERY_RESULT_AVAILABLE_EXT),
    result: query => old.getQueryObjectEXT(query, old.QUERY_RESULT_EXT)
  };
}

class Samples {
  #values = [];

  #next = 0;

  add(value) {
    this.#values[this.#next] = value;
    this.#next = (this.#next + 1) % WINDOW;
  }

  get average() {
    if (!this.#values.length) return null;
    return this.#values.reduce((sum, value) => sum + value, 0) / this.#values.length;
  }
}

class Profiler {
  /** @type {Map<string, {cpu: Samples, gpu: Samples}>} */
  #rows = new Map();

  /** Containers whose render method is replaced. */
  #wrapped = new Set();

  #pending = [];

  #pool = [];

  #timer = null;

  #active = false;

  #measuring = false;

  /** Whether this frame measures the whole canvas instead of the layers. */
  #totalFrame = false;

  #hookId = null;

  get active() {
    return this.#active;
  }

  /** Whether the browser can measure the graphics card. Without it there are only CPU times. */
  get hasGpu() {
    return !!this.#timer;
  }

  start() {
    if (this.#active || !canvas.app?.renderer) return;
    this.#active = true;
    this.#timer = getTimer(canvas.app.renderer.gl);
    this.#install();
    // The layers of a new scene are the same objects, but their groups may have been drawn again
    this.#hookId = Hooks.on("canvasReady", () => {
      this.#uninstall();
      this.#install();
    });
  }

  stop() {
    if (!this.#active) return;
    this.#active = false;
    Hooks.off("canvasReady", this.#hookId);
    this.#uninstall();
    for (const { query } of this.#pending) this.#timer.delete(query);
    for (const query of this.#pool) this.#timer.delete(query);
    this.#pending = [];
    this.#pool = [];
    this.#timer = null;
  }

  /** @returns {{key: string, cpu: number|null, gpu: number|null}[]}   Averages in milliseconds, whole canvas first */
  getRows() {
    return [...this.#rows].map(([key, { cpu, gpu }]) => ({ key, cpu: cpu.average, gpu: gpu.average }));
  }

  /** The averages as a Markdown table, for comparing settings. */
  snapshot() {
    if (!this.#active) return null;
    const format = value => value?.toFixed(3) ?? "–";
    const { width, height, percent } = getCanvasPixels();
    return [`Canvas: ${width} × ${height} pixels (${percent}%)`, "", "| Layer | GPU ms | CPU ms |", "|---|---|---|",
      ...this.getRows().map(({ key, gpu, cpu }) => `| ${key} | ${format(gpu)} | ${format(cpu)} |`)].join("\n");
  }

  /** Run `fn`, measured as part of a row when this is a frame that measures the layers. */
  measure(key, fn) {
    if (!this.#active || this.#totalFrame || this.#measuring) fn();
    else this.#measure(key, fn);
  }

  #install() {
    this.#rows.clear();
    // The renderer instead of the stage, to include the work Foundry and modules do right before drawing
    this.#wrap(TOTAL, canvas.app.renderer, (render, object, options) => {
      if (this.#measuring || (object !== canvas.stage) || options?.renderTexture) return render();
      this.#read();
      this.#totalFrame = !this.#totalFrame;
      if (this.#totalFrame) this.#measure(TOTAL, render);
      else render();
    });
    this.#rows.set(LIGHT_FIELDS, { cpu: new Samples(), gpu: new Samples() });
    for (const [key, getLayer] of Object.entries(LAYERS)) {
      const layer = getLayer();
      if (!layer || this.#wrapped.has(layer)) continue;
      this.#wrap(key, layer, render => this.measure(key, render));
    }
  }

  /** Replace the render method of a container or the renderer. */
  #wrap(key, container, fn) {
    this.#rows.set(key, { cpu: new Samples(), gpu: new Samples() });
    this.#wrapped.add(container);
    const { render } = container;
    const had = Object.hasOwn(container, "render");
    container.render = (...args) => fn(() => render.apply(container, args), ...args);
    container.render.restore = () => {
      if (had) container.render = render;
      else delete container.render;
    };
  }

  #uninstall() {
    // Not ours anymore if another module replaced it in the meantime: leave its wrapper alone
    for (const container of this.#wrapped) container.render.restore?.();
    this.#wrapped.clear();
  }

  #measure(key, render) {
    const row = this.#rows.get(key);
    const query = (this.#timer && (this.#pending.length < MAX_PENDING)) ? (this.#pool.pop() ?? this.#timer.create())
      : null;
    // What earlier layers left in the batch belongs to them
    canvas.app.renderer.batch.flush();
    if (query) this.#timer.begin(query);
    this.#measuring = true;
    const start = performance.now();
    try {
      render();
      canvas.app.renderer.batch.flush();
    } finally {
      this.#measuring = false;
      row.cpu.add(performance.now() - start);
      if (query) {
        this.#timer.end();
        this.#pending.push({ row, query });
      }
    }
  }

  /** Collect the results of earlier frames. */
  #read() {
    if (!this.#pending.length) return;
    // After e.g. a change of the GPU's clock speed the running results are worthless
    const disjoint = this.#timer.disjoint();
    this.#pending = this.#pending.filter(({ row, query }) => {
      if (!disjoint) {
        if (!this.#timer.isReady(query)) return true;
        row.gpu.add(this.#timer.result(query) / 1e6);
        this.#pool.push(query);
      }
      else this.#timer.delete(query);
      return false;
    });
  }
}

export const profiler = new Profiler();
