import { makeTerrain, mulberry32 } from "../noise";
import { bool, num, snapEdge, type VectorPattern } from "./types";

interface MatrixGeometry {
  spacing: number;
  /** Flat [x, y, v, kind] per dot; kind 0 normal, 1 bright, 2 accent. */
  dots: Float32Array;
}

export const matrix: VectorPattern<MatrixGeometry> = {
  kind: "vector",
  id: "matrix",
  name: "Matrix",
  inspiredBy: "Matrix",
  roles: [
    { key: "background", label: "Background", from: "bg" },
    { key: "dot", label: "Dots", from: "ink2" },
    { key: "bright", label: "Bright dots", from: "ink" },
    { key: "accent", label: "Accent dots", from: "accent" },
  ],
  params: [
    { key: "spacing", label: "Spacing", type: "range", min: 3, max: 40, step: 0.5, default: 9, unit: "pt" },
    { key: "flow", label: "Wave scale", type: "range", min: 40, max: 1200, step: 10, default: 300, unit: "pt" },
    { key: "minSize", label: "Min dot", type: "range", min: 0, max: 1, step: 0.01, default: 0.15 },
    { key: "maxSize", label: "Max dot", type: "range", min: 0.1, max: 1, step: 0.01, default: 0.72 },
    { key: "bright", label: "Bright threshold", type: "range", min: 0.3, max: 1, step: 0.01, default: 0.78 },
    { key: "accent", label: "Accent dots", type: "range", min: 0, max: 0.1, step: 0.002, default: 0.01 },
    { key: "square", label: "Square dots", type: "toggle", default: false },
  ],

  build({ wPt, hPt, seed, params }) {
    const rand = mulberry32(seed ^ 0x3a7e);
    const terrain = makeTerrain(rand, { size: num(params, "flow"), octaves: 3, roughness: 0.55, warp: 0.5 });
    const s = num(params, "spacing");
    const bright = num(params, "bright");
    const accent = num(params, "accent");
    const cols = Math.ceil(wPt / s) + 1;
    const rows = Math.ceil(hPt / s) + 1;
    const ox = (wPt - (cols - 1) * s) / 2;
    const oy = (hPt - (rows - 1) * s) / 2;
    const dots = new Float32Array(cols * rows * 4);
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = ox + c * s;
        const y = oy + r * s;
        const v = Math.min(1, Math.max(0, terrain(x, y) * 0.95 + 0.5));
        dots[i++] = x;
        dots[i++] = y;
        dots[i++] = v;
        dots[i++] = rand() < accent ? 2 : v >= bright ? 1 : 0;
      }
    }
    return { spacing: s, dots };
  },

  paint(p, g, c, { k, wPt, hPt, params }) {
    p.fillStyle = c.background;
    p.fillRect(0, 0, wPt, hPt);
    const lo = num(params, "minSize");
    const hi = Math.max(lo, num(params, "maxSize"));
    const square = bool(params, "square");
    const colors = [c.dot, c.bright, c.accent];
    for (let kind = 0; kind < 3; kind++) {
      p.fillStyle = colors[kind];
      p.beginPath();
      for (let i = 0; i < g.dots.length; i += 4) {
        if (g.dots[i + 3] !== kind) continue;
        const v = kind === 2 ? 1 : g.dots[i + 2];
        const rad = ((lo + (hi - lo) * v) * g.spacing) / 2;
        if (rad * k < 0.35) continue;
        const x = g.dots[i];
        const y = g.dots[i + 1];
        if (square) {
          const x0 = snapEdge(x - rad, k);
          const y0 = snapEdge(y - rad, k);
          const side = Math.max(1 / k, snapEdge(x + rad, k) - x0);
          p.rect(x0, y0, side, side);
        } else {
          p.moveTo(x + rad, y);
          p.arc(x, y, rad, 0, Math.PI * 2);
        }
      }
      p.fill();
    }
  },
};
