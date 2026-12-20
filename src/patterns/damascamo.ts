import { contour, fillBands, refine, tracePolyline, type Polyline } from "../contours";
import { fieldRange, makeTerrain, mulberry32, sampleField } from "../noise";
import { lineWidth, num, str, type VectorPattern } from "./types";

interface DamaCamoGeometry {
  rings: Polyline[][];
}

export const damascamo: VectorPattern<DamaCamoGeometry> = {
  kind: "vector",
  id: "damascamo",
  name: "Damascus Camo",
  inspiredBy: "Warzone Damascus camo",
  defaultTheme: "warzone",
  roles: [
    { key: "background", label: "Base band", from: "bg" },
    { key: "teal", label: "Light band", from: "ink2" },
    { key: "deep", label: "Deep band", from: "muted" },
    { key: "orange", label: "Accent band", from: "accent" },
    { key: "line", label: "Outlines", from: "ink" },
  ],
  params: [
    {
      key: "mirror",
      label: "Symmetry",
      type: "select",
      options: [
        { value: "x", label: "Left / right" },
        { value: "xy", label: "Four-way" },
        { value: "none", label: "None" },
      ],
      default: "x",
    },
    { key: "size", label: "Feature scale", type: "range", min: 100, max: 1200, step: 10, default: 520, unit: "pt" },
    { key: "bands", label: "Band count", type: "range", min: 12, max: 72, step: 1, default: 42 },
    { key: "detail", label: "Detail", type: "range", min: 1, max: 6, step: 1, default: 4 },
    { key: "roughness", label: "Roughness", type: "range", min: 0.2, max: 0.7, step: 0.01, default: 0.45 },
    { key: "warp", label: "Swirl", type: "range", min: 0, max: 2, step: 0.02, default: 0.55 },
    { key: "outline", label: "Outline weight", type: "range", min: 0, max: 4, step: 0.05, default: 1.1, unit: "pt" },
  ],

  build({ wPt, hPt, seed, params }) {
    const size = num(params, "size");
    const mirror = str(params, "mirror");
    const rand = mulberry32(seed ^ 0xdc0a);
    const terrain = makeTerrain(rand, {
      size,
      octaves: num(params, "detail"),
      roughness: num(params, "roughness"),
      warp: num(params, "warp"),
    });
    // A small offset keeps the mirror seam off the exact center so it isn't always the busiest spot.
    const cx = wPt / 2;
    const cy = hPt / 2;
    const fn = (x: number, y: number) => {
      const mx = mirror === "none" ? x : Math.abs(x - cx) + size * 0.15;
      const my = mirror === "xy" ? Math.abs(y - cy) + size * 0.15 : y;
      return terrain(mx, my);
    };
    const step = Math.max(2, Math.max(wPt, hPt) / 1100);
    const field = sampleField(wPt, hPt, step, fn);
    const [lo, hi] = fieldRange(field);
    const count = num(params, "bands");
    const dl = (hi - lo) / (count + 1);
    const rings = contour(field, { start: lo + dl, step: dl, count }, true).map((ls) => ls.map((r) => refine(r, 1)));
    return { rings };
  },

  paint(p, g, c, { k, wPt, hPt, params }) {
    p.fillStyle = c.background;
    p.fillRect(0, 0, wPt, hPt);
    p.lineJoin = "round";
    p.lineCap = "round";
    // Mostly-blue cycle with teal and orange ribbons; region above ring i uses colors[(i + 1) % 6].
    fillBands(p, g.rings, [c.background, c.teal, c.background, c.deep, c.orange, c.deep]);
    const ow = num(params, "outline");
    if (ow > 0) {
      // Strong outlines wrap the orange ribbons; softer ones trace the other bands.
      p.strokeStyle = c.line;
      p.lineWidth = lineWidth(ow, k);
      p.beginPath();
      g.rings.forEach((lines, i) => {
        if (i % 6 === 3 || i % 6 === 4) for (const l of lines) tracePolyline(p, l);
      });
      p.stroke();
      p.globalAlpha = 0.5;
      p.lineWidth = lineWidth(ow * 0.5, k);
      p.beginPath();
      g.rings.forEach((lines, i) => {
        if (i % 6 !== 3 && i % 6 !== 4) for (const l of lines) tracePolyline(p, l);
      });
      p.stroke();
      p.globalAlpha = 1;
    }
  },
};
