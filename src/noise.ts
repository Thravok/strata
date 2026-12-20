export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GRAD = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

export function createSimplex2D(rand: () => number): (x: number, y: number) => number {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  return (xin, yin) => {
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t);
    const y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j & 255;

    let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      const g = GRAD[perm[ii + perm[jj]] & 7];
      t0 *= t0;
      n += t0 * t0 * (g[0] * x0 + g[1] * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) {
      const g = GRAD[perm[ii + i1 + perm[jj + j1]] & 7];
      t1 *= t1;
      n += t1 * t1 * (g[0] * x1 + g[1] * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) {
      const g = GRAD[perm[ii + 1 + perm[jj + 1]] & 7];
      t2 *= t2;
      n += t2 * t2 * (g[0] * x2 + g[1] * y2);
    }
    return 70 * n;
  };
}

export interface TerrainOptions {
  /** Approximate feature size in points; larger = bigger hills. */
  size: number;
  octaves: number;
  roughness: number;
  warp: number;
}

/** Seeded fBm terrain with domain warping, sampled in point coordinates. */
export function makeTerrain(rand: () => number, opts: TerrainOptions): (x: number, y: number) => number {
  const noise = createSimplex2D(rand);
  const warpA = createSimplex2D(rand);
  const warpB = createSimplex2D(rand);
  const ox = rand() * 1000;
  const oy = rand() * 1000;
  const freq = 1 / opts.size;
  return (px, py) => {
    const x = px * freq + ox;
    const y = py * freq + oy;
    const wx = x + opts.warp * warpA(x * 0.7, y * 0.7);
    const wy = y + opts.warp * warpB(x * 0.7 + 5.2, y * 0.7 + 1.3);
    let amp = 1;
    let f = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < opts.octaves; o++) {
      sum += amp * noise(wx * f, wy * f);
      norm += amp;
      amp *= opts.roughness;
      f *= 2.03;
    }
    return sum / norm;
  };
}

export interface Field {
  cols: number;
  rows: number;
  /** Grid spacing in points; sample (c, r) sits at (c * step, r * step). */
  step: number;
  data: Float32Array;
}

/** Samples `fn` on a grid that fully covers a `width` x `height` point area. */
export function sampleField(
  width: number,
  height: number,
  step: number,
  fn: (x: number, y: number) => number,
): Field {
  const cols = Math.ceil(width / step) + 2;
  const rows = Math.ceil(height / step) + 2;
  const data = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) data[r * cols + c] = fn(c * step, r * step);
  }
  return { cols, rows, step, data };
}

export function fieldRange(f: Field): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of f.data) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return [lo, hi];
}
