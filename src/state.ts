import { detectDevice, getDevice } from "./devices";
import { defaultParams, getPattern, PATTERNS } from "./patterns";
import type { Colors, Params } from "./patterns/types";

export const STEPS = ["Pattern", "Colors", "Device", "Fine-tune", "Download"] as const;
export const LAST_STEP = STEPS.length - 1;
/** Steps after this one need a confirmed screen size. */
export const DEVICE_STEP = STEPS.indexOf("Device");

export interface Settings {
  pattern: string;
  seed: string;
  /** Physical output pixels. */
  width: number;
  height: number;
  /** Device pixel ratio the wallpaper is designed for. */
  scale: number;
  theme: string;
  params: Record<string, Params>;
  overrides: Record<string, Colors>;
  /** Picked device, or undefined for a manually entered size. */
  deviceId?: string;
  /** Whether the user has confirmed a screen (device or manual). */
  sized: boolean;
  step: number;
}

export function randomSeed(): string {
  const words = ["ridge", "basin", "mesa", "delta", "fjord", "summit", "canyon", "atoll", "tundra", "karst", "dune", "crater"];
  return `${words[Math.floor(Math.random() * words.length)]}-${Math.floor(Math.random() * 9000 + 1000)}`;
}

/** Until a device is picked, previews use the visitor's own screen so the early steps look right. */
function provisionalSize() {
  const d = detectDevice();
  const ok = d.w >= 64 && d.h >= 64 && d.w <= 16384 && d.h <= 16384;
  return ok ? { width: d.w, height: d.h, scale: d.scale } : { width: 1206, height: 2622, scale: 3 };
}

export function defaultSettings(): Settings {
  return {
    pattern: "topo",
    seed: randomSeed(),
    ...provisionalSize(),
    theme: "blackout",
    params: Object.fromEntries(PATTERNS.map((p) => [p.id, defaultParams(p)])),
    overrides: {},
    sized: false,
    step: 0,
  };
}

export function paramsFor(s: Settings): Params {
  const p = getPattern(s.pattern);
  return { ...defaultParams(p), ...(s.params[p.id] ?? {}) };
}

/** Compact hash: only values that differ from defaults are stored. */
export function encodeHash(s: Settings): string {
  const p = getPattern(s.pattern);
  const defs = defaultParams(p);
  const changed = Object.fromEntries(Object.entries(paramsFor(s)).filter(([k, v]) => defs[k] !== v));
  const data = {
    st: s.step,
    ...(s.deviceId ? { d: s.deviceId } : {}),
    ...(s.sized ? { w: s.width, h: s.height, x: s.scale } : {}),
    p: s.pattern,
    s: s.seed,
    t: s.theme,
    ...(Object.keys(changed).length ? { o: changed } : {}),
    ...(s.overrides[p.id] && Object.keys(s.overrides[p.id]).length ? { c: s.overrides[p.id] } : {}),
  };
  return "#" + encodeURIComponent(JSON.stringify(data));
}

export function decodeHash(hash: string, base: Settings): Settings {
  try {
    const raw = decodeURIComponent(hash.replace(/^#/, ""));
    if (!raw) return base;
    const d = JSON.parse(raw);
    const s: Settings = structuredClone(base);
    if (typeof d.p === "string") s.pattern = getPattern(d.p).id;
    if (typeof d.s === "string") s.seed = d.s;
    if (Number.isFinite(d.w) && d.w > 0 && Number.isFinite(d.h) && d.h > 0) {
      s.width = Math.round(d.w);
      s.height = Math.round(d.h);
      s.sized = true;
    }
    if (Number.isFinite(d.x) && d.x > 0) s.scale = d.x;
    const dev = getDevice(d.d);
    if (dev) {
      s.deviceId = dev.id;
      if (!s.sized) Object.assign(s, { width: dev.w, height: dev.h, scale: dev.scale, sized: true });
    }
    if (typeof d.t === "string") s.theme = d.t;
    if (d.o && typeof d.o === "object") s.params[s.pattern] = { ...s.params[s.pattern], ...d.o };
    if (d.c && typeof d.c === "object") s.overrides[s.pattern] = d.c;
    if (Number.isInteger(d.st)) s.step = Math.max(0, Math.min(LAST_STEP, d.st));
    if (!s.sized) s.step = Math.min(s.step, DEVICE_STEP);
    return s;
  } catch {
    return base;
  }
}
