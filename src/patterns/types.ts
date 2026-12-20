import type { Painter } from "../painter";

export type PaletteKey = "bg" | "ink" | "ink2" | "muted" | "accent" | "accent2";

export interface Role {
  key: string;
  label: string;
  from: PaletteKey;
}

/** `primary` params are shown up front in Fine-tune; the rest sit under "More options". */
export type ParamDef = { key: string; label: string; primary?: boolean } & (
  | { type: "range"; min: number; max: number; step: number; default: number; unit?: string }
  | { type: "toggle"; default: boolean }
  | { type: "select"; options: { value: string; label: string }[]; default: string }
);

/** Params flagged primary, or the first few when a pattern doesn't flag any. */
export function primaryKeys(defs: ParamDef[]): Set<string> {
  const flagged = defs.filter((d) => d.primary);
  return new Set((flagged.length ? flagged : defs.slice(0, 4)).map((d) => d.key));
}

export type Params = Record<string, number | boolean | string>;
export type Colors = Record<string, string>;

export interface BuildInput {
  /** Logical size in points (physical pixels / scale). */
  wPt: number;
  hPt: number;
  seed: number;
  params: Params;
}

export interface PaintInfo {
  /** Device pixels per point for the surface being painted. */
  k: number;
  wPt: number;
  hPt: number;
  params: Params;
}

interface PatternBase {
  id: string;
  name: string;
  /** Short note on the dbrand design it is inspired by. */
  inspiredBy: string;
  /** Template applied when the pattern is picked, for patterns defined by their colors. */
  defaultTheme?: string;
  roles: Role[];
  params: ParamDef[];
}

export interface VectorPattern<G = unknown> extends PatternBase {
  kind: "vector";
  /** Geometry in points; independent of pixel density, so it is cached and reused. */
  build(input: BuildInput): G;
  paint(p: Painter, g: G, colors: Colors, info: PaintInfo): void;
}

export interface RasterPattern<G = unknown> extends PatternBase {
  kind: "raster";
  /** Raster patterns are computed per physical pixel for exact output. */
  build(input: BuildInput & { wPx: number; hPx: number }): G;
  paint(g: G, colors: Colors, out: Uint8ClampedArray, wPx: number, hPx: number, params: Params): void;
}

export type Pattern = VectorPattern<any> | RasterPattern<any>;

export const num = (p: Params, key: string) => Number(p[key]);
export const bool = (p: Params, key: string) => Boolean(p[key]);
export const str = (p: Params, key: string) => String(p[key]);

/** Stroke width in points, never thinner than one device pixel. */
export function lineWidth(pt: number, k: number): number {
  return Math.max(pt, 1 / k);
}

/** Stroke width rounded to a whole number of device pixels. */
export function crispWidth(pt: number, k: number): number {
  return Math.max(1, Math.round(pt * k)) / k;
}

/** Snaps a line coordinate so a `crispWidth` stroke covers whole device pixels. */
export function snap(v: number, widthPt: number, k: number): number {
  const w = Math.max(1, Math.round(widthPt * k));
  return (Math.round(v * k) + (w % 2 ? 0.5 : 0)) / k;
}

/** Snaps an edge (for fills) to the device pixel grid so adjacent rects never seam. */
export function snapEdge(v: number, k: number): number {
  return Math.round(v * k) / k;
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const v = parseInt(h.slice(0, 6), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}

export function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}
