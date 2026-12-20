import { makeTerrain, mulberry32 } from "../noise";
import { lineWidth, num, type VectorPattern } from "./types";

interface Cell {
  x: number;
  y: number;
  /** 0..1 noise value driving size/fill. */
  v: number;
  hot: boolean;
}

interface SwarmGeometry {
  r: number;
  cells: Cell[];
}

export const swarm: VectorPattern<SwarmGeometry> = {
  kind: "vector",
  id: "swarm",
  name: "Swarm",
  inspiredBy: "Swarm",
  roles: [
    { key: "background", label: "Background", from: "bg" },
    { key: "fill", label: "Cell fill", from: "muted" },
    { key: "outline", label: "Cell outline", from: "ink2" },
    { key: "hot", label: "Highlight cells", from: "accent" },
  ],
  params: [
    { key: "radius", label: "Cell size", type: "range", min: 5, max: 60, step: 1, default: 16, unit: "pt" },
    { key: "flow", label: "Flow scale", type: "range", min: 60, max: 1200, step: 10, default: 360, unit: "pt" },
    { key: "minScale", label: "Min cell", type: "range", min: 0, max: 0.9, step: 0.01, default: 0.25 },
    { key: "fillAmount", label: "Filled cells", type: "range", min: 0, max: 1, step: 0.01, default: 0.45 },
    { key: "hot", label: "Highlights", type: "range", min: 0, max: 0.3, step: 0.005, default: 0.015 },
    { key: "width", label: "Outline", type: "range", min: 0.25, max: 3, step: 0.05, default: 0.8, unit: "pt" },
  ],

  build({ wPt, hPt, seed, params }) {
    const rand = mulberry32(seed ^ 0x5a4a);
    const terrain = makeTerrain(rand, { size: num(params, "flow"), octaves: 3, roughness: 0.5, warp: 0.8 });
    const r = num(params, "radius");
    const hot = num(params, "hot");
    const dx = Math.sqrt(3) * r;
    const dy = 1.5 * r;
    const cells: Cell[] = [];
    for (let row = -1, y = 0; y < hPt + r * 2; row++, y = row * dy) {
      const xOff = row & 1 ? dx / 2 : 0;
      for (let x = -dx + xOff; x < wPt + dx; x += dx) {
        const v = Math.min(1, Math.max(0, terrain(x, y) * 0.9 + 0.5));
        cells.push({ x, y, v, hot: v > 0.6 && rand() < hot * 4 });
      }
    }
    return { r, cells };
  },

  paint(p, g, c, { k, wPt, hPt, params }) {
    p.fillStyle = c.background;
    p.fillRect(0, 0, wPt, hPt);
    const minScale = num(params, "minScale");
    const fillCut = 1 - num(params, "fillAmount");
    const hex = (cx: number, cy: number, rr: number) => {
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const x = cx + rr * Math.cos(a);
        const y = cy + rr * Math.sin(a);
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      p.closePath();
    };
    const scaleOf = (v: number) => (minScale + (1 - minScale) * v) * g.r * 0.92;

    p.fillStyle = c.fill;
    p.beginPath();
    for (const cell of g.cells) if (cell.v >= fillCut && !cell.hot) hex(cell.x, cell.y, scaleOf(cell.v));
    p.fill();

    p.fillStyle = c.hot;
    p.beginPath();
    for (const cell of g.cells) if (cell.hot) hex(cell.x, cell.y, scaleOf(cell.v));
    p.fill();

    p.strokeStyle = c.outline;
    p.lineWidth = lineWidth(num(params, "width"), k);
    p.lineJoin = "round";
    p.beginPath();
    for (const cell of g.cells) hex(cell.x, cell.y, scaleOf(cell.v));
    p.stroke();
  },
};
