import { contour, fillBands, refine, type Polyline } from "../contours";
import { makeTerrain, mulberry32, sampleField } from "../noise";
import { fillLinearGradient } from "../painter";
import { bool, num, str, type VectorPattern } from "./types";

interface DamascusGeometry {
  rings: Polyline[][];
}

/** Deterministic 0..1 hash for lattice jitter. */
function hash2(i: number, j: number, seed: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const damascus: VectorPattern<DamascusGeometry> = {
  kind: "vector",
  id: "damascus",
  name: "Damascus",
  inspiredBy: "Triple White Damascus",
  roles: [
    { key: "background", label: "Steel layer", from: "muted" },
    { key: "light", label: "Nickel layer", from: "ink2" },
    { key: "mid", label: "Alternate nickel", from: "accent2" },
  ],
  params: [
    {
      key: "style",
      label: "Forging style",
      type: "select",
      options: [
        { value: "random", label: "Flowing (classic)" },
        { value: "raindrop", label: "Raindrop" },
        { value: "ladder", label: "Ladder" },
        { value: "feather", label: "Feather" },
      ],
      default: "random",
    },
    { key: "band", label: "Layer pitch", type: "range", min: 3, max: 40, step: 0.5, default: 11, unit: "pt" },
    { key: "ratio", label: "Nickel thickness", type: "range", min: 0.15, max: 0.85, step: 0.01, default: 0.5 },
    { key: "feature", label: "Feature spacing", type: "range", min: 40, max: 800, step: 5, default: 340, unit: "pt" },
    { key: "depth", label: "Feature depth", type: "range", min: 0, max: 3, step: 0.05, default: 0.7 },
    { key: "size", label: "Flow scale", type: "range", min: 60, max: 1600, step: 10, default: 620, unit: "pt" },
    { key: "warp", label: "Flow strength", type: "range", min: 0, max: 2, step: 0.02, default: 0.5 },
    { key: "angle", label: "Angle", type: "range", min: -90, max: 90, step: 1, default: 8, unit: "°" },
    { key: "sheen", label: "Metallic sheen", type: "toggle", default: true },
  ],

  build({ wPt, hPt, seed, params }) {
    const band = num(params, "band");
    const ratio = num(params, "ratio");
    const size = num(params, "size");
    const warp = num(params, "warp");
    const D = num(params, "feature");
    const depth = num(params, "depth");
    const style = str(params, "style");
    const a = (num(params, "angle") * Math.PI) / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rand = mulberry32(seed ^ 0xda5c);
    const terrain = makeTerrain(rand, { size, octaves: 3, roughness: 0.45, warp: 0.4 });
    const hseed = Math.floor(rand() * 2 ** 31);

    const R = D * 0.5;
    const dropAmp = (depth * R) / band;
    const feature = (along: number, across: number): number => {
      if (style === "raindrop") {
        const gi = Math.floor(along / D);
        const gj = Math.floor(across / D);
        let sum = 0;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const i = gi + di;
            const j = gj + dj;
            const cx = (i + 0.2 + 0.6 * hash2(i, j, hseed)) * D;
            const cy = (j + 0.2 + 0.6 * hash2(j, i, hseed ^ 0x9e37)) * D;
            const rr = ((along - cx) ** 2 + (across - cy) ** 2) / (R * R);
            if (rr < 1) sum += (1 - rr) * (1 - rr);
          }
        }
        return sum * dropAmp;
      }
      if (style === "ladder") {
        const u = along / D;
        const t = Math.abs(u - Math.floor(u) - 0.5) * 2;
        return t * t * (3 - 2 * t) * depth * (D / band) * 0.6;
      }
      if (style === "feather") {
        const u = along / D;
        const d = (u - Math.floor(u) - 0.5) * D;
        return (Math.sqrt(d * d + (band * 0.8) ** 2) * depth) / band;
      }
      return 0;
    };

    const fn = (x: number, y: number) => {
      const along = x * ca + y * sa;
      const across = y * ca - x * sa;
      return (across + terrain(x, y) * warp * size * 0.5) / band + feature(along, across);
    };

    const thin = band * Math.min(ratio, 1 - ratio);
    const step = Math.max(thin / 2, Math.max(wPt, hPt) / 2000);
    const field = sampleField(wPt, hPt, step, fn);
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of field.data) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const start = Math.floor(lo);
    const count = Math.max(1, Math.ceil(hi - start) + 1);
    const refineAll = (sets: Polyline[][]) => sets.map((ls) => ls.map((r) => refine(r, 1)));
    const nickelIn = refineAll(contour(field, { start, step: 1, count }, true));
    const nickelOut = refineAll(contour(field, { start: start + ratio, step: 1, count }, true));
    const rings: Polyline[][] = [];
    for (let i = 0; i < count; i++) rings.push(nickelIn[i], nickelOut[i]);
    return { rings };
  },

  paint(p, g, c, { wPt, hPt, params }) {
    p.fillStyle = c.background;
    p.fillRect(0, 0, wPt, hPt);
    fillBands(p, g.rings, [c.background, c.light, c.background, c.mid]);
    if (bool(params, "sheen")) {
      fillLinearGradient(
        p,
        [0, 0],
        [wPt, hPt],
        [
          { offset: 0, color: "#ffffff", alpha: 0.16 },
          { offset: 0.32, color: "#ffffff", alpha: 0 },
          { offset: 0.55, color: "#ffffff", alpha: 0.07 },
          { offset: 0.72, color: "#000000", alpha: 0 },
          { offset: 1, color: "#000000", alpha: 0.24 },
        ],
        [0, 0, wPt, hPt],
      );
    }
  },
};
