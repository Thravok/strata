import { getDevice, type Category, type Device } from "../devices";
import { getPattern } from "../patterns";
import type { Colors } from "../patterns/types";
import type { RenderJob } from "../render";
import { decodeHash, defaultSettings, paramsFor, type Settings } from "../state";
import { getTheme, resolveColors } from "../themes";

export const app: { state: Settings } = { state: decodeHash(location.hash, defaultSettings()) };

export interface CommitOpts {
  /** Re-render the current step's controls. */
  step?: boolean;
  /** Re-render the live preview (default true). */
  preview?: boolean;
}

const listeners: ((o: CommitOpts) => void)[] = [];
export const onCommit = (fn: (o: CommitOpts) => void) => listeners.push(fn);
export const commit = (o: CommitOpts = {}) => listeners.forEach((fn) => fn(o));

export function currentDevice(): Device | undefined {
  return getDevice(app.state.deviceId);
}

/** Device category for framing and how-to copy, guessed from the size for manual entries. */
export function currentCategory(): Category {
  const d = currentDevice();
  if (d) return d.category;
  const { width: w, height: h, scale } = app.state;
  if (h > w) return w / scale < 600 ? "phone" : "tablet";
  return "monitor";
}

export function deviceLabel(): string {
  const s = app.state;
  const d = currentDevice();
  return d ? d.name : `Custom ${s.width}×${s.height}`;
}

export function colorsFor(patternId: string, s: Settings = app.state): Colors {
  const pattern = getPattern(patternId);
  return resolveColors(pattern, getTheme(s.theme), s.overrides[pattern.id]);
}

export function currentJob(colors?: Colors): RenderJob {
  const s = app.state;
  return {
    pattern: s.pattern,
    seed: s.seed,
    width: s.width,
    height: s.height,
    scale: s.scale,
    params: paramsFor(s),
    colors: colors ?? colorsFor(s.pattern),
  };
}
