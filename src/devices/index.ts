import { ANDROID, ANDROID_BRANDS } from "./android";
import { APPLE } from "./apple";
import { OTHER } from "./other";
import type { Device, Platform } from "./types";

export * from "./types";
export { ANDROID_BRANDS };

export const DEVICES: Device[] = [...APPLE, ...ANDROID, ...OTHER];

const byId = new Map(DEVICES.map((d) => [d.id, d]));
export const getDevice = (id: string | undefined) => (id ? byId.get(id) : undefined);

export const devicesFor = (platform: Platform) => DEVICES.filter((d) => d.platform === platform);

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/galaxy|google|apple/g, " ")
    .replace(/[^a-z0-9.+]+/g, " ")
    .trim();

/** Every query token must prefix-match a word in the device's name, brand or aliases. */
export function searchDevices(query: string, limit = 40): Device[] {
  const tokens = norm(query).split(" ").filter(Boolean);
  if (!tokens.length) return [];
  const scored: { d: Device; score: number }[] = [];
  for (const d of DEVICES) {
    const hay = norm([d.brand, d.name, ...(d.aliases ?? [])].join(" "));
    const words = hay.split(" ");
    let score = 0;
    let ok = true;
    for (const t of tokens) {
      const exact = words.includes(t);
      if (exact) score += 3;
      else if (words.some((w) => w.startsWith(t))) score += 1;
      else if (hay.replace(/ /g, "").includes(t)) score += 0.5;
      else {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    // Prefer shorter names ("Pixel 10" over "Pixel 10 Pro XL") and newer devices.
    score -= words.length * 0.05;
    score += (d.year - 2000) * 0.01;
    scored.push({ d, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.d);
}

export interface Detected {
  platform: Platform;
  /** Physical pixels of the current screen, matching the device list orientation. */
  w: number;
  h: number;
  scale: number;
  matches: Device[];
  label: string;
}

export function isIOS(): boolean {
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export function detectDevice(): Detected {
  const ua = navigator.userAgent;
  const scale = Math.round((window.devicePixelRatio || 1) * 1000) / 1000;
  let w = Math.round(window.screen.width * scale);
  let h = Math.round(window.screen.height * scale);
  const touch = navigator.maxTouchPoints > 1;
  const platform: Platform = isIOS() || /Macintosh/.test(ua) ? "apple" : /Android/.test(ua) ? "android" : "other";
  const mobile = touch && (platform !== "other" || /Mobi/.test(ua));
  if (mobile ? w > h : w < h) [w, h] = [h, w];
  const near = (a: number, b: number) => Math.abs(a - b) <= 4;
  const matches = DEVICES.filter(
    (d) => d.platform === platform && ((near(d.w, w) && near(d.h, h)) || (near(d.w, h) && near(d.h, w))),
  ).sort((a, b) => b.year - a.year);
  const kind = /iPhone/.test(ua) ? "iPhone" : isIOS() ? "iPad" : platform === "apple" ? "Mac" : platform === "android" ? "Android device" : "screen";
  return { platform, w, h, scale, matches, label: kind };
}
