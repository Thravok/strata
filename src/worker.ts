/// <reference lib="webworker" />
import { renderSvg, renderTo, type RenderJob } from "./render";
import type { Colors } from "./patterns/types";

export type WorkerRequest =
  | { id: number; type: "preview"; job: RenderJob; w: number; h: number }
  | { id: number; type: "thumbs"; job: RenderJob; w: number; h: number; zoom: number; palettes: Colors[] }
  | { id: number; type: "png"; job: RenderJob }
  | { id: number; type: "svg"; job: RenderJob };

export type WorkerResponse =
  | { id: number; type: "preview"; bitmap: ImageBitmap; ms: number }
  | { id: number; type: "thumbs"; bitmaps: ImageBitmap[] }
  | { id: number; type: "png"; blob: Blob; ms: number }
  | { id: number; type: "svg"; svg: string; ms: number }
  | { id: number; type: "error"; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

function surface(w: number, h: number) {
  const canvas = new OffscreenCanvas(w, h);
  const c = canvas.getContext("2d", { alpha: false });
  if (!c) throw new Error("OffscreenCanvas 2D is not supported in this browser.");
  return { canvas, c };
}

ctx.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  const t0 = performance.now();
  try {
    if (msg.type === "preview") {
      const { canvas, c } = surface(msg.w, msg.h);
      renderTo(c, msg.job, msg.w, msg.h);
      const bitmap = canvas.transferToImageBitmap();
      ctx.postMessage({ id: msg.id, type: "preview", bitmap, ms: performance.now() - t0 } satisfies WorkerResponse, [bitmap]);
    } else if (msg.type === "thumbs") {
      const bitmaps = msg.palettes.map((colors) => {
        const { canvas, c } = surface(msg.w, msg.h);
        renderTo(c, msg.job, msg.w, msg.h, colors, msg.zoom);
        return canvas.transferToImageBitmap();
      });
      ctx.postMessage({ id: msg.id, type: "thumbs", bitmaps } satisfies WorkerResponse, bitmaps);
    } else if (msg.type === "png") {
      const { canvas, c } = surface(msg.job.width, msg.job.height);
      renderTo(c, msg.job, msg.job.width, msg.job.height);
      const blob = await canvas.convertToBlob({ type: "image/png" });
      ctx.postMessage({ id: msg.id, type: "png", blob, ms: performance.now() - t0 } satisfies WorkerResponse);
    } else {
      const svg = renderSvg(msg.job);
      ctx.postMessage({ id: msg.id, type: "svg", svg, ms: performance.now() - t0 } satisfies WorkerResponse);
    }
  } catch (err) {
    ctx.postMessage({ id: msg.id, type: "error", message: err instanceof Error ? err.message : String(err) } satisfies WorkerResponse);
  }
};
