import { contour, fillBands, refine, type Polyline } from "../contours";
import { makeTerrain, mulberry32, sampleField, type Field } from "../noise";
import { num, type Params, type VectorPattern } from "./types";

export const CAMO_ROLES = [
  { key: "background", label: "Base", from: "bg" as const },
  { key: "c1", label: "Layer 1", from: "muted" as const },
  { key: "c2", label: "Layer 2", from: "accent2" as const },
  { key: "c3", label: "Layer 3", from: "ink2" as const },
];

const COVERAGE = [0.55, 0.36, 0.18];

export interface CamoLayer {
  field: Field;
  threshold: number;
  fn: (x: number, y: number) => number;
}

/** Independent noise layers, each thresholded to cover a fixed share of the area. */
export function camoLayers(wPt: number, hPt: number, seed: number, params: Params, step: number): CamoLayer[] {
  const rand = mulberry32(seed ^ 0xca30);
  const size = num(params, "size");
  const rough = num(params, "roughness");
  const scale = num(params, "coverage");
  return COVERAGE.map((cov, i) => {
    const fn = makeTerrain(rand, { size: size * (1 - i * 0.15), octaves: 4, roughness: rough, warp: 0.3 });
    const field = sampleField(wPt, hPt, step, fn);
    const sorted = Float32Array.from(field.data).sort();
    const q = Math.min(0.98, Math.max(0.02, 1 - cov * scale));
    return { field, threshold: sorted[Math.floor(q * (sorted.length - 1))], fn };
  });
}

interface CamoGeometry {
  layers: Polyline[][][];
}

export const camo: VectorPattern<CamoGeometry> = {
  kind: "vector",
  id: "camo",
  name: "Camo",
  inspiredBy: "Black Camo",
  roles: CAMO_ROLES,
  params: [
    { key: "size", label: "Blob size", type: "range", min: 40, max: 800, step: 10, default: 200, unit: "pt" },
    { key: "roughness", label: "Edge roughness", type: "range", min: 0.2, max: 0.75, step: 0.01, default: 0.45 },
    { key: "coverage", label: "Coverage", type: "range", min: 0.3, max: 1.5, step: 0.05, default: 1 },
  ],

  build({ wPt, hPt, seed, params }) {
    const step = Math.max(2, Math.max(wPt, hPt) / 1000);
    const layers = camoLayers(wPt, hPt, seed, params, step).map((l) =>
      contour(l.field, { start: l.threshold, step: 1, count: 1 }, true).map((ls) => ls.map((r) => refine(r, 1))),
    );
    return { layers };
  },

  paint(p, g, c, { wPt, hPt }) {
    p.fillStyle = c.background;
    p.fillRect(0, 0, wPt, hPt);
    g.layers.forEach((rings, i) => fillBands(p, rings, [c.background, c[`c${i + 1}`]]));
  },
};
