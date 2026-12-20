import { contour, findPeaks, refine, tracePolyline, type Peak, type Polyline } from "../contours";
import { fieldRange, makeTerrain, mulberry32, sampleField } from "../noise";
import { bool, crispWidth, lineWidth, num, snap, type VectorPattern } from "./types";

interface TopoGeometry {
  levels: Polyline[][];
  peaks: Peak[];
}

export const topo: VectorPattern<TopoGeometry> = {
  kind: "vector",
  id: "topo",
  name: "Topographic",
  inspiredBy: "Area 51",
  roles: [
    { key: "background", label: "Background", from: "bg" },
    { key: "major", label: "Major contours", from: "ink" },
    { key: "minor", label: "Minor contours", from: "ink2" },
    { key: "dashed", label: "Dashed contours", from: "ink2" },
    { key: "grid", label: "Grid", from: "ink2" },
    { key: "peaks", label: "Peak markers", from: "accent" },
  ],
  params: [
    { key: "size", label: "Terrain scale", primary: true, type: "range", min: 80, max: 1200, step: 10, default: 420, unit: "pt" },
    { key: "levels", label: "Contour count", primary: true, type: "range", min: 8, max: 70, step: 1, default: 20 },
    { key: "majorEvery", label: "Major every", type: "range", min: 0, max: 10, step: 1, default: 5 },
    { key: "detail", label: "Detail", type: "range", min: 1, max: 7, step: 1, default: 3 },
    { key: "roughness", label: "Roughness", type: "range", min: 0.2, max: 0.75, step: 0.01, default: 0.4 },
    { key: "warp", label: "Warp", type: "range", min: 0, max: 2, step: 0.05, default: 0.2 },
    { key: "minorWidth", label: "Minor line", type: "range", min: 0.25, max: 3, step: 0.05, default: 0.7, unit: "pt" },
    { key: "majorWidth", label: "Major line", type: "range", min: 0.5, max: 5, step: 0.05, default: 1.4, unit: "pt" },
    { key: "dashed", label: "Dashed contours", type: "toggle", default: true },
    { key: "grid", label: "Grid", primary: true, type: "toggle", default: true },
    { key: "gridSize", label: "Grid spacing", type: "range", min: 60, max: 800, step: 10, default: 230, unit: "pt" },
    { key: "peaks", label: "Peak markers", primary: true, type: "toggle", default: true },
  ],

  build({ wPt, hPt, seed, params }) {
    const size = num(params, "size");
    const rand = mulberry32(seed);
    const terrain = makeTerrain(rand, {
      size,
      octaves: num(params, "detail"),
      roughness: num(params, "roughness"),
      warp: num(params, "warp"),
    });
    const step = Math.max(2.5, Math.max(wPt, hPt) / 900);
    const field = sampleField(wPt, hPt, step, terrain);
    const [lo, hi] = fieldRange(field);
    const count = num(params, "levels");
    const dl = (hi - lo) / (count + 1);
    const levels = contour(field, { start: lo + dl, step: dl, count }).map((ls) =>
      ls.filter((l) => l.pts.length >= 8).map((l) => refine(l, 2)),
    );
    const radius = Math.max(3, Math.round((size * 0.35) / step));
    const peaks = findPeaks(field, radius, lo + (hi - lo) * 0.55, 2).filter(
      (pk) => pk.x > 12 && pk.y > 12 && pk.x < wPt - 12 && pk.y < hPt - 12,
    );
    return { levels, peaks };
  },

  paint(p, g, c, { k, wPt, hPt, params: opts }) {
    p.fillStyle = c.background;
    p.fillRect(0, 0, wPt, hPt);
    p.lineJoin = "round";
    p.lineCap = "round";
    const majorEvery = num(opts, "majorEvery");
    const dashedOn = bool(opts, "dashed");
    const minorW = lineWidth(num(opts, "minorWidth"), k);
    const majorW = lineWidth(num(opts, "majorWidth"), k);
    const dashIndex = majorEvery > 1 ? Math.floor(majorEvery / 2) : -1;

    const groups: { minor: Polyline[]; major: Polyline[]; dashed: Polyline[] } = { minor: [], major: [], dashed: [] };
    g.levels.forEach((lines, i) => {
      const idx = i + 1;
      if (majorEvery > 0 && idx % majorEvery === 0) groups.major.push(...lines);
      else if (dashedOn && dashIndex > 0 && idx % majorEvery === dashIndex) groups.dashed.push(...lines);
      else groups.minor.push(...lines);
    });

    const strokeGroup = (lines: Polyline[], color: string, width: number, dash: number[]) => {
      if (!lines.length) return;
      p.strokeStyle = color;
      p.lineWidth = width;
      p.setLineDash(dash);
      p.beginPath();
      for (const l of lines) tracePolyline(p, l);
      p.stroke();
    };
    strokeGroup(groups.minor, c.minor, minorW, []);
    strokeGroup(groups.dashed, c.dashed, minorW, [minorW * 5, minorW * 4]);
    strokeGroup(groups.major, c.major, majorW, []);
    p.setLineDash([]);

    if (bool(opts, "grid")) {
      const gs = num(opts, "gridSize");
      const gw = crispWidth(num(opts, "minorWidth"), k);
      p.strokeStyle = c.grid;
      p.lineWidth = gw;
      p.lineCap = "butt";
      p.setLineDash([gs / 16, gs / 26]);
      p.beginPath();
      const ox = (wPt % gs) / 2 || gs / 2;
      const oy = (hPt % gs) / 2 || gs / 2;
      for (let x = ox; x < wPt; x += gs) {
        const sx = snap(x, gw, k);
        p.moveTo(sx, 0);
        p.lineTo(sx, hPt);
      }
      for (let y = oy; y < hPt; y += gs) {
        const sy = snap(y, gw, k);
        p.moveTo(0, sy);
        p.lineTo(wPt, sy);
      }
      p.stroke();
      p.setLineDash([]);
    }

    if (bool(opts, "peaks") && g.peaks.length) {
      const pw = crispWidth(num(opts, "minorWidth") * 1.2, k);
      const arm = 6;
      p.strokeStyle = c.peaks;
      p.lineWidth = pw;
      p.lineCap = "butt";
      p.beginPath();
      for (const pk of g.peaks) {
        const x = snap(pk.x, pw, k);
        const y = snap(pk.y, pw, k);
        p.moveTo(x - arm, y);
        p.lineTo(x + arm, y);
        p.moveTo(x, y - arm);
        p.lineTo(x, y + arm);
      }
      p.stroke();
    }
  },
};
