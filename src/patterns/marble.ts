import { makeTerrain, mulberry32 } from "../noise";
import { hexToRgb, num, type RasterPattern } from "./types";

interface MarbleGeometry {
  /** Interleaved per-pixel intensities: [vein, fine, gold, cloud] as bytes. */
  data: Uint8Array;
}

const COARSE = 4;

export const marble: RasterPattern<MarbleGeometry> = {
  kind: "raster",
  id: "marble",
  name: "Marble",
  inspiredBy: "White Marble",
  roles: [
    { key: "background", label: "Stone", from: "bg" },
    { key: "cloud", label: "Clouding", from: "muted" },
    { key: "fine", label: "Fine veins", from: "ink2" },
    { key: "vein", label: "Main veins", from: "ink" },
    { key: "gold", label: "Gold veins", from: "accent" },
  ],
  params: [
    { key: "size", label: "Vein scale", type: "range", min: 60, max: 1200, step: 10, default: 380, unit: "pt" },
    { key: "turbulence", label: "Turbulence", type: "range", min: 0.5, max: 10, step: 0.1, default: 3 },
    { key: "sharpness", label: "Vein sharpness", type: "range", min: 3, max: 60, step: 1, default: 14 },
    { key: "angle", label: "Angle", type: "range", min: -90, max: 90, step: 1, default: 35, unit: "°" },
    { key: "fineAmt", label: "Fine veins", type: "range", min: 0, max: 1, step: 0.01, default: 0.55 },
    { key: "goldAmt", label: "Gold veins", type: "range", min: 0, max: 1, step: 0.01, default: 0 },
    { key: "cloudAmt", label: "Clouding", type: "range", min: 0, max: 1, step: 0.01, default: 0.45 },
  ],

  build({ wPx, hPx, wPt, seed, params }) {
    const k = wPx / wPt;
    const rand = mulberry32(seed ^ 0x3a2b);
    const size = num(params, "size");
    const turb = num(params, "turbulence");
    const sharp = num(params, "sharpness");
    const a = (num(params, "angle") * Math.PI) / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const f1 = makeTerrain(rand, { size, octaves: 5, roughness: 0.5, warp: 0.6 });
    const f2 = makeTerrain(rand, { size: size * 0.5, octaves: 4, roughness: 0.55, warp: 0.5 });
    const fc = makeTerrain(rand, { size: size * 1.4, octaves: 4, roughness: 0.5, warp: 0.5 });

    // Low-frequency phase fields are smooth, so sample them coarsely and
    // interpolate; the sharp vein profile is then evaluated per pixel.
    const gc = Math.ceil(wPx / COARSE) + 2;
    const gr = Math.ceil(hPx / COARSE) + 2;
    const p1 = new Float32Array(gc * gr);
    const p2 = new Float32Array(gc * gr);
    const p3 = new Float32Array(gc * gr);
    const pc = new Float32Array(gc * gr);
    for (let r = 0; r < gr; r++) {
      for (let c = 0; c < gc; c++) {
        const x = (c * COARSE) / k;
        const y = (r * COARSE) / k;
        const i = r * gc + c;
        const n1 = f1(x, y);
        const n2 = f2(x, y);
        p1[i] = ((x * ca + y * sa) / size) * Math.PI * 1.2 + n1 * turb;
        p2[i] = n2 * turb * 2.2 + ((x * sa - y * ca) / size) * 3;
        p3[i] = n1 * turb * 1.3 + 2.1 + (y / size) * 1.7;
        pc[i] = fc(x, y);
      }
    }

    const data = new Uint8Array(wPx * hPx * 4);
    let o = 0;
    for (let y = 0; y < hPx; y++) {
      const gy = y / COARSE;
      const r0 = Math.floor(gy);
      const ty = gy - r0;
      for (let x = 0; x < wPx; x++) {
        const gx = x / COARSE;
        const c0 = Math.floor(gx);
        const tx = gx - c0;
        const i = r0 * gc + c0;
        const j = i + gc;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        const l1 = p1[i] * w00 + p1[i + 1] * w10 + p1[j] * w01 + p1[j + 1] * w11;
        const l2 = p2[i] * w00 + p2[i + 1] * w10 + p2[j] * w01 + p2[j + 1] * w11;
        const l3 = p3[i] * w00 + p3[i + 1] * w10 + p3[j] * w01 + p3[j + 1] * w11;
        const lc = pc[i] * w00 + pc[i + 1] * w10 + pc[j] * w01 + pc[j + 1] * w11;
        const v1 = 1 - Math.abs(Math.sin(l1));
        // Crisp core plus a faint wide halo gives veins some depth.
        const vein = 0.8 * Math.pow(v1, sharp) + 0.2 * Math.pow(v1, sharp * 0.12);
        const fine = Math.pow(1 - Math.abs(Math.sin(l2)), sharp * 2.5);
        const gold = Math.pow(1 - Math.abs(Math.sin(l3)), sharp * 3);
        const cloud = lc * 0.5 + 0.5;
        data[o] = vein * 255;
        data[o + 1] = fine * 255;
        data[o + 2] = gold * 255;
        data[o + 3] = Math.max(0, Math.min(1, cloud)) * 255;
        o += 4;
      }
    }
    return { data };
  },

  paint(g, c, out, wPx, hPx, params) {
    const bg = hexToRgb(c.background);
    const cl = hexToRgb(c.cloud);
    const fn = hexToRgb(c.fine);
    const vn = hexToRgb(c.vein);
    const gd = hexToRgb(c.gold);
    const fineAmt = num(params, "fineAmt");
    const goldAmt = num(params, "goldAmt");
    const cloudAmt = num(params, "cloudAmt");
    const d = g.data;
    const n = wPx * hPx * 4;
    for (let o = 0; o < n; o += 4) {
      const cloud = (d[o + 3] / 255) * cloudAmt;
      const fine = (d[o + 1] / 255) * fineAmt;
      const vein = d[o] / 255;
      const gold = (d[o + 2] / 255) * goldAmt;
      for (let ch = 0; ch < 3; ch++) {
        let col = bg[ch] + (cl[ch] - bg[ch]) * cloud;
        col += (fn[ch] - col) * fine;
        col += (vn[ch] - col) * vein;
        col += (gd[ch] - col) * gold;
        out[o + ch] = col;
      }
      out[o + 3] = 255;
    }
  },
};
