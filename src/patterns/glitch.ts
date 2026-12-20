import { mulberry32 } from "../noise";
import { CAMO_ROLES, camoLayers } from "./camo";
import { num, snapEdge, type VectorPattern } from "./types";

interface Run {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
}

interface GlitchGeometry {
  runs: Run[];
}

export const glitch: VectorPattern<GlitchGeometry> = {
  kind: "vector",
  id: "glitch",
  name: "Glitch Camo",
  inspiredBy: "Glitch Camo",
  roles: [...CAMO_ROLES, { key: "glitch", label: "Glitch bars", from: "accent" }],
  params: [
    { key: "size", label: "Blob size", type: "range", min: 40, max: 800, step: 10, default: 240, unit: "pt" },
    { key: "roughness", label: "Edge roughness", type: "range", min: 0.2, max: 0.75, step: 0.01, default: 0.42 },
    { key: "coverage", label: "Coverage", type: "range", min: 0.3, max: 1.5, step: 0.05, default: 1 },
    { key: "pixel", label: "Pixel size", type: "range", min: 2, max: 40, step: 1, default: 9, unit: "pt" },
    { key: "shift", label: "Glitch shift", type: "range", min: 0, max: 1, step: 0.01, default: 0.35 },
    { key: "bars", label: "Glitch bars", type: "range", min: 0, max: 60, step: 1, default: 10 },
  ],

  build({ wPt, hPt, seed, params }) {
    const px = num(params, "pixel");
    const rand = mulberry32(seed ^ 0x611c);
    const layers = camoLayers(wPt, hPt, seed, params, Math.max(px, 4));
    const cols = Math.ceil(wPt / px);
    const rows = Math.ceil(hPt / px);
    const shift = num(params, "shift");

    const rowShift = new Int32Array(rows);
    for (let r = 0; r < rows; ) {
      const band = 1 + Math.floor(rand() * 6);
      const s = rand() < shift ? Math.round((rand() - 0.5) * 2 * shift * 30) : 0;
      for (let i = 0; i < band && r < rows; i++, r++) rowShift[r] = s;
    }

    const runs: Run[] = [];
    for (let r = 0; r < rows; r++) {
      let start = 0;
      let prev = -1;
      for (let c = 0; c <= cols; c++) {
        let color = -1;
        if (c < cols) {
          const x = (c + rowShift[r] + 0.5) * px;
          const y = (r + 0.5) * px;
          color = 0;
          layers.forEach((l, i) => {
            if (l.fn(x, y) >= l.threshold) color = i + 1;
          });
        }
        if (color !== prev) {
          if (prev > 0) runs.push({ x: start * px, y: r * px, w: (c - start) * px, h: px, color: prev });
          start = c;
          prev = color;
        }
      }
    }

    const bars = num(params, "bars");
    for (let i = 0; i < bars; i++) {
      const w = (2 + Math.floor(rand() * 18)) * px;
      runs.push({
        x: Math.floor((rand() * wPt) / px) * px,
        y: Math.floor((rand() * hPt) / px) * px,
        w,
        h: px * (rand() < 0.7 ? 0.5 : 1),
        color: 4,
      });
    }
    return { runs };
  },

  paint(p, g, c, { k, wPt, hPt }) {
    p.fillStyle = c.background;
    p.fillRect(0, 0, wPt, hPt);
    const colors = [c.background, c.c1, c.c2, c.c3, c.glitch];
    for (let ci = 1; ci < colors.length; ci++) {
      p.fillStyle = colors[ci];
      p.beginPath();
      for (const run of g.runs) {
        if (run.color !== ci) continue;
        const x0 = snapEdge(run.x, k);
        const y0 = snapEdge(run.y, k);
        p.rect(x0, y0, snapEdge(run.x + run.w, k) - x0, snapEdge(run.y + run.h, k) - y0);
      }
      p.fill();
    }
  },
};
