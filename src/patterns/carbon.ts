import { mulberry32 } from "../noise";
import { hexToRgb, num, type RasterPattern } from "./types";

interface CarbonGeometry {
  towPx: number;
  phase: number;
}

export const carbon: RasterPattern<CarbonGeometry> = {
  kind: "raster",
  id: "carbon",
  name: "Carbon Fiber",
  inspiredBy: "Black Carbon",
  roles: [
    { key: "background", label: "Resin (gaps)", from: "bg" },
    { key: "weave", label: "Weave", from: "muted" },
    { key: "sheen", label: "Sheen", from: "ink2" },
  ],
  params: [
    { key: "tow", label: "Tow width", type: "range", min: 2, max: 30, step: 0.5, default: 6, unit: "pt" },
    { key: "sheen", label: "Sheen", type: "range", min: 0, max: 1, step: 0.01, default: 0.55 },
    { key: "fibers", label: "Fiber detail", type: "range", min: 0, max: 0.3, step: 0.01, default: 0.08 },
  ],

  build({ wPx, wPt, seed, params }) {
    const k = wPx / wPt;
    return { towPx: num(params, "tow") * k, phase: mulberry32(seed)() * Math.PI * 2 };
  },

  paint(g, c, out, wPx, hPx, params) {
    const base = hexToRgb(c.background);
    const weave = hexToRgb(c.weave);
    const sheen = hexToRgb(c.sheen);
    const sheenAmt = num(params, "sheen");
    const fiberAmt = num(params, "fibers");
    const tow = g.towPx;
    // Below ~3 px per tow the weave aliases into moire; fade it toward flat.
    const contrast = Math.min(1, Math.max(0, (tow - 2) / 2));
    const diag = (Math.PI * 2) / (wPx + hPx);
    let o = 0;
    for (let y = 0; y < hPx; y++) {
      const v = (y + 0.5) / tow;
      const j = Math.floor(v);
      const fv = v - j;
      for (let x = 0; x < wPx; x++) {
        const u = (x + 0.5) / tow;
        const i = Math.floor(u);
        const fu = u - i;
        const horizontal = ((i - j) & 3) < 2;
        const across = horizontal ? fv : fu;
        const along = horizontal ? fu : fv;
        let shade = Math.pow(Math.sin(Math.PI * across), 0.55) * (0.9 + 0.1 * Math.sin(Math.PI * along));
        shade += fiberAmt * Math.sin(across * Math.PI * 2 * 9) * shade;
        const dirTone = horizontal ? 1 : 0.7;
        const sg = 0.5 + 0.5 * Math.sin((x + y) * diag + g.phase);
        const hl = Math.pow(horizontal ? sg : 1 - sg, 3) * sheenAmt * shade;
        const w = (shade * dirTone * contrast + (1 - contrast) * 0.6);
        for (let ch = 0; ch < 3; ch++) {
          const col = base[ch] + (weave[ch] - base[ch]) * w;
          out[o + ch] = col + (sheen[ch] - col) * hl * contrast;
        }
        out[o + 3] = 255;
        o += 4;
      }
    }
  },
};
