import { getPattern } from "../patterns";
import type { Colors } from "../patterns/types";
import type { RenderJob } from "../render";
import type { WorkerRequest, WorkerResponse } from "../worker";
import RenderWorker from "../worker?worker";
import { $ } from "./dom";
import { app, currentCategory, currentJob, deviceLabel } from "./store";

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

/** Promise wrapper around a render worker. */
class Renderer {
  private worker = new RenderWorker();
  private nextId = 1;
  private inflight = new Map<number, (r: WorkerResponse) => void>();

  constructor() {
    this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const cb = this.inflight.get(e.data.id);
      this.inflight.delete(e.data.id);
      cb?.(e.data);
    };
  }

  send(req: WithoutId<WorkerRequest>): Promise<WorkerResponse> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.inflight.set(id, resolve);
      this.worker.postMessage({ ...req, id });
    });
  }
}

const main = new Renderer();
const thumbsWorker = new Renderer();

/** Latest-wins: while one job runs, only the newest request waits behind it. */
function latestWins() {
  let busy = false;
  let pending: (() => Promise<void>) | undefined;
  const run = async (job: () => Promise<void>) => {
    busy = true;
    try {
      await job();
    } finally {
      busy = false;
      const next = pending;
      pending = undefined;
      if (next) void run(next);
    }
  };
  return (job: () => Promise<void>) => {
    if (busy) pending = job;
    else void run(job);
  };
}

// ---------- live preview ----------

/** Keeps the preview cheap on phones: ~1.5 MP for vector patterns, less for per-pixel raster ones. */
const PREVIEW_MAX_PX = 1.5e6;
const RASTER_MAX_PX = 0.7e6;

const schedulePreview = latestWins();

export function renderPreview() {
  const canvas = $<HTMLCanvasElement>("preview");
  const frame = $<HTMLDivElement>("frame");
  const stage = $<HTMLDivElement>("frameStage");
  const status = $<HTMLSpanElement>("status");
  const s = app.state;
  const category = currentCategory();
  frame.dataset.kind = category;
  $<HTMLSpanElement>("previewLabel").textContent = !s.sized
    ? "Preview on this screen"
    : s.deviceId
      ? `${deviceLabel()} · ${s.width}×${s.height}`
      : deviceLabel();

  schedulePreview(async () => {
    const dpr = window.devicePixelRatio || 1;
    const bezel = parseFloat(getComputedStyle(frame).getPropertyValue("--bezel")) || 0;
    const availW = Math.max(60, stage.clientWidth - bezel * 2);
    const availH = Math.max(60, stage.clientHeight - bezel * 2);
    const fit = Math.min(availW / s.width, availH / s.height, 1 / dpr);
    const cssW = Math.max(1, s.width * fit);
    const cssH = Math.max(1, s.height * fit);
    const cap = getPattern(s.pattern).kind === "raster" ? RASTER_MAX_PX : PREVIEW_MAX_PX;
    const density = Math.min(dpr, Math.sqrt(cap / (cssW * cssH)));
    const w = Math.max(1, Math.round(cssW * density));
    const h = Math.max(1, Math.round(cssH * density));
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    status.textContent = "Rendering…";
    const r = await main.send({ type: "preview", job: currentJob(), w, h });
    if (r.type === "error") {
      status.textContent = `Error: ${r.message}`;
      return;
    }
    if (r.type !== "preview") return;
    canvas.width = r.bitmap.width;
    canvas.height = r.bitmap.height;
    canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(r.bitmap);
    status.textContent = r.ms >= 1 ? `${Math.round(r.ms)} ms` : "";
  });
}

// ---------- thumbnails ----------

let thumbGeneration = 0;
let thumbChain: Promise<unknown> = Promise.resolve();

/** Invalidates queued thumbnails (e.g. when leaving a step). */
export function cancelThumbs() {
  thumbGeneration++;
}

/** Thumbnail size and zoom for the current screen aspect; zoom shows a crop near real line weights. */
export function thumbGeometry(cssWidth: number, s = app.state) {
  const dpr = window.devicePixelRatio || 1;
  const aspect = s.height / s.width;
  const cssH = Math.min(cssWidth * aspect, cssWidth * 1.6);
  const cssW = cssH / aspect;
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));
  return { w, h, zoom: Math.max(1, (0.4 * s.width) / w) };
}

/** Queues one thumbnail job per call; stale generations are skipped before they reach the worker. */
export function renderThumbs(job: RenderJob, palettes: Colors[], cssWidth: number): Promise<ImageBitmap[] | null> {
  const gen = thumbGeneration;
  const { w, h, zoom } = thumbGeometry(cssWidth);
  const p = thumbChain.then(async () => {
    if (gen !== thumbGeneration) return null;
    const r = await thumbsWorker.send({ type: "thumbs", job, w, h, zoom, palettes });
    return r.type === "thumbs" ? r.bitmaps : null;
  });
  thumbChain = p.catch(() => null);
  return p;
}

export function paintBitmap(canvas: HTMLCanvasElement, bmp: ImageBitmap) {
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(bmp);
}

// ---------- export ----------

/** Full-resolution render in a throwaway worker so a huge export never blocks previews. */
export function exportFile(kind: "png" | "svg", job: RenderJob = currentJob()): Promise<{ blob: Blob; ms: number }> {
  return new Promise((resolve, reject) => {
    const w = new RenderWorker();
    w.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const r = e.data;
      w.terminate();
      if (r.type === "png") resolve({ blob: r.blob, ms: r.ms });
      else if (r.type === "svg") resolve({ blob: new Blob([r.svg], { type: "image/svg+xml" }), ms: r.ms });
      else if (r.type === "error") reject(new Error(r.message));
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message || "Render failed"));
    };
    w.postMessage({ id: 0, type: kind, job } satisfies WorkerRequest);
  });
}

export function fileName(ext: string) {
  const s = app.state;
  const slug = s.seed.replace(/[^a-z0-9-]+/gi, "-").slice(0, 40);
  const suffix = s.scale !== 1 ? `@${s.scale}x` : "";
  return `strata-${s.pattern}-${s.theme}-${slug}-${s.width}x${s.height}${suffix}.${ext}`;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
