import { hashSeed } from "./noise";
import { SvgPainter, type Painter } from "./painter";
import { getPattern } from "./patterns";
import type { Colors, Params, Pattern } from "./patterns/types";

export interface RenderJob {
  pattern: string;
  seed: string;
  /** Full-size physical pixels and device scale; these define the point space. */
  width: number;
  height: number;
  scale: number;
  params: Params;
  colors: Colors;
}

const cache = new Map<string, unknown>();
const MAX_CACHE = 4;

function cached<T>(key: string, make: () => T): T {
  if (cache.has(key)) {
    const v = cache.get(key) as T;
    cache.delete(key);
    cache.set(key, v);
    return v;
  }
  const v = make();
  cache.set(key, v);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  return v;
}

function geometry(pattern: Pattern, job: RenderJob, wPx: number, hPx: number) {
  const wPt = job.width / job.scale;
  const hPt = job.height / job.scale;
  const input = { wPt, hPt, seed: hashSeed(job.seed), params: job.params };
  if (pattern.kind === "vector") {
    const key = JSON.stringify([pattern.id, job.seed, wPt, hPt, job.params]);
    return cached(key, () => pattern.build(input));
  }
  const key = JSON.stringify([pattern.id, job.seed, wPt, hPt, wPx, hPx, job.params]);
  return cached(key, () => pattern.build({ ...input, wPx, hPx }));
}

/**
 * Renders the wallpaper so that it exactly fills a `wPx` x `hPx` surface.
 * `zoom` > 1 shows a centered crop instead (used for template thumbnails).
 */
export function renderTo(
  ctx: OffscreenCanvasRenderingContext2D,
  job: RenderJob,
  wPx: number,
  hPx: number,
  colors = job.colors,
  zoom = 1,
): void {
  const pattern = getPattern(job.pattern);
  const wPt = job.width / job.scale;
  const hPt = job.height / job.scale;
  const fullW = Math.round(wPx * zoom);
  const fullH = Math.round(hPx * zoom);
  const ox = Math.round((fullW - wPx) / 2);
  const oy = Math.round((fullH - hPx) / 2);
  const g = geometry(pattern, job, fullW, fullH);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, wPx, hPx);
  if (pattern.kind === "raster") {
    const img = ctx.createImageData(fullW, fullH);
    pattern.paint(g, colors, img.data, fullW, fullH, job.params);
    ctx.putImageData(img, -ox, -oy);
    return;
  }
  const kx = fullW / wPt;
  const ky = fullH / hPt;
  ctx.setTransform(kx, 0, 0, ky, -ox, -oy);
  pattern.paint(ctx as unknown as Painter, g, colors, { k: kx, wPt, hPt, params: job.params });
}

export function renderSvg(job: RenderJob): string {
  const pattern = getPattern(job.pattern);
  if (pattern.kind !== "vector") throw new Error(`${pattern.name} is a raster pattern; export PNG instead.`);
  const wPt = job.width / job.scale;
  const hPt = job.height / job.scale;
  const g = geometry(pattern, job, job.width, job.height);
  const svg = new SvgPainter(wPt, hPt, job.width, job.height);
  pattern.paint(svg, g, job.colors, { k: job.scale, wPt, hPt, params: job.params });
  return svg.toString();
}
