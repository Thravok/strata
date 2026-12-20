import type { Field } from "./noise";
import type { Painter } from "./painter";

export interface Polyline {
  /** Flat [x0, y0, x1, y1, ...] in points. */
  pts: number[];
  closed: boolean;
}

export interface Levels {
  start: number;
  step: number;
  count: number;
}

// Edge order: 0 top, 1 right, 2 bottom, 3 left. Corner bits: tl=8 tr=4 br=2 bl=1.
const TABLE: number[][] = [
  [], [3, 2], [2, 1], [3, 1], [0, 1], [], [0, 2], [3, 0],
  [3, 0], [0, 2], [], [0, 1], [3, 1], [2, 1], [3, 2], [],
];

/**
 * Marching squares for many evenly spaced iso-levels at once. Each cell only
 * visits the levels its corner values straddle, so cost scales with the number
 * of crossings rather than cells x levels.
 *
 * With `closeAtBorder`, the field is surrounded by a sentinel ring well below
 * every level so all contours become closed rings, which makes them fillable.
 */
export function contour(field: Field, levels: Levels, closeAtBorder = false): Polyline[][] {
  let { cols, rows, data } = field;
  const step = field.step;
  let off = 0;
  if (closeAtBorder) {
    const low = levels.start - levels.step * 1000;
    const pc = cols + 2;
    const pr = rows + 2;
    const padded = new Float32Array(pc * pr).fill(low);
    for (let r = 0; r < rows; r++) {
      padded.set(data.subarray(r * cols, (r + 1) * cols), (r + 1) * pc + 1);
    }
    cols = pc;
    rows = pr;
    data = padded;
    off = -step;
  }

  const segs: number[][] = Array.from({ length: levels.count }, () => []);
  const { start, step: dl, count } = levels;

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i0 = r * cols + c;
      const a = data[i0];
      const b = data[i0 + 1];
      const cc = data[i0 + cols + 1];
      const d = data[i0 + cols];
      const mn = Math.min(a, b, cc, d);
      const mx = Math.max(a, b, cc, d);
      let lo = Math.floor((mn - start) / dl) + 1;
      let hi = Math.floor((mx - start) / dl);
      if (lo < 0) lo = 0;
      if (hi > count - 1) hi = count - 1;
      if (lo > hi) continue;

      const top = i0 * 2;
      const right = (i0 + 1) * 2 + 1;
      const bottom = (i0 + cols) * 2;
      const left = i0 * 2 + 1;
      const edges = [top, right, bottom, left];

      for (let li = lo; li <= hi; li++) {
        const L = start + li * dl;
        const idx = (a >= L ? 8 : 0) | (b >= L ? 4 : 0) | (cc >= L ? 2 : 0) | (d >= L ? 1 : 0);
        const out = segs[li];
        if (idx === 5 || idx === 10) {
          const centerHigh = (a + b + cc + d) / 4 >= L;
          const cutTlBr = (idx === 5) === centerHigh;
          if (cutTlBr) out.push(left, top, bottom, right);
          else out.push(top, right, left, bottom);
        } else {
          const t = TABLE[idx];
          if (t.length) out.push(edges[t[0]], edges[t[1]]);
        }
      }
    }
  }

  return segs.map((s, li) => chain(s, start + li * dl, data, cols, step, off));
}

function chain(segs: number[], L: number, data: Float32Array, cols: number, step: number, off: number): Polyline[] {
  const nseg = segs.length >> 1;
  const adj = new Map<number, number>();
  const adj2 = new Map<number, number>();
  for (let s = 0; s < nseg; s++) {
    for (const e of [segs[s * 2], segs[s * 2 + 1]]) {
      if (adj.has(e)) adj2.set(e, s);
      else adj.set(e, s);
    }
  }
  const other = (e: number, s: number) => (segs[s * 2] === e ? segs[s * 2 + 1] : segs[s * 2]);
  const nextSeg = (e: number, s: number) => {
    const s1 = adj.get(e);
    if (s1 !== undefined && s1 !== s) return s1;
    const s2 = adj2.get(e);
    if (s2 !== undefined && s2 !== s) return s2;
    return -1;
  };

  const point = (e: number, out: number[]) => {
    const cell = e >> 1;
    const c = cell % cols;
    const r = (cell / cols) | 0;
    const va = data[cell];
    if ((e & 1) === 0) {
      const vb = data[cell + 1];
      const t = (L - va) / (vb - va);
      out.push((c + t) * step + off, r * step + off);
    } else {
      const vb = data[cell + cols];
      const t = (L - va) / (vb - va);
      out.push(c * step + off, (r + t) * step + off);
    }
  };

  const used = new Uint8Array(nseg);
  const lines: Polyline[] = [];
  for (let s0 = 0; s0 < nseg; s0++) {
    if (used[s0]) continue;
    used[s0] = 1;
    const first = segs[s0 * 2];
    const fwd: number[] = [first, segs[s0 * 2 + 1]];
    let cur = s0;
    let e = fwd[1];
    for (;;) {
      const nx = nextSeg(e, cur);
      if (nx < 0 || used[nx]) break;
      used[nx] = 1;
      e = other(e, nx);
      fwd.push(e);
      cur = nx;
    }
    const closed = e === first;
    let edges = fwd;
    if (!closed) {
      const back: number[] = [];
      cur = s0;
      e = first;
      for (;;) {
        const nx = nextSeg(e, cur);
        if (nx < 0 || used[nx]) break;
        used[nx] = 1;
        e = other(e, nx);
        back.push(e);
        cur = nx;
      }
      edges = back.reverse().concat(fwd);
    } else {
      edges.pop();
    }
    const pts: number[] = [];
    for (const ed of edges) point(ed, pts);
    lines.push({ pts, closed });
  }
  return lines;
}

/** Chaikin corner cutting; open lines keep their endpoints pinned. */
export function smooth(line: Polyline, iterations = 2): Polyline {
  let p = line.pts;
  for (let it = 0; it < iterations; it++) {
    const n = p.length >> 1;
    if (n < 3) break;
    const out: number[] = [];
    if (!line.closed) out.push(p[0], p[1]);
    const segCount = line.closed ? n : n - 1;
    for (let i = 0; i < segCount; i++) {
      const j = (i + 1) % n;
      const x0 = p[i * 2], y0 = p[i * 2 + 1];
      const x1 = p[j * 2], y1 = p[j * 2 + 1];
      out.push(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1, 0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1);
    }
    if (!line.closed) out.push(p[(n - 1) * 2], p[(n - 1) * 2 + 1]);
    p = out;
  }
  return { pts: p, closed: line.closed };
}

/** Douglas–Peucker; `tol` is in points and should stay well below a device pixel. */
export function simplify(line: Polyline, tol: number): Polyline {
  const p = line.pts;
  const n = p.length >> 1;
  if (n < 4) return line;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack = [0, n - 1];
  const tol2 = tol * tol;
  while (stack.length) {
    const b = stack.pop()!;
    const a = stack.pop()!;
    const ax = p[a * 2], ay = p[a * 2 + 1];
    const dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay;
    const len2 = dx * dx + dy * dy || 1e-12;
    let maxD = -1;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const px = p[i * 2] - ax, py = p[i * 2 + 1] - ay;
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
      const ex = px - t * dx, ey = py - t * dy;
      const d = ex * ex + ey * ey;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tol2) {
      keep[idx] = 1;
      stack.push(a, idx, idx, b);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
  return { pts: out, closed: line.closed };
}

/** Smooth, then drop points that no longer change the rendered curve. */
export function refine(line: Polyline, iterations = 2, tol = 0.06): Polyline {
  return simplify(smooth(line, iterations), tol);
}

export function tracePolyline(p: Painter, line: Polyline): void {
  const pts = line.pts;
  if (pts.length < 4) return;
  p.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
  if (line.closed) p.closePath();
}

export interface Peak {
  x: number;
  y: number;
  value: number;
}

/** Local maxima within `radius` cells that are at least `minValue` high. */
export function findPeaks(f: Field, radius: number, minValue: number, margin: number): Peak[] {
  const { cols, rows, data, step } = f;
  const peaks: Peak[] = [];
  for (let r = margin; r < rows - margin; r++) {
    for (let c = margin; c < cols - margin; c++) {
      const v = data[r * cols + c];
      if (v < minValue) continue;
      let isMax = true;
      for (let dy = -radius; dy <= radius && isMax; dy++) {
        const rr = r + dy;
        if (rr < 0 || rr >= rows) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const cc = c + dx;
          if (cc < 0 || cc >= cols || (dx === 0 && dy === 0)) continue;
          if (data[rr * cols + cc] > v) {
            isMax = false;
            break;
          }
        }
      }
      if (isMax) peaks.push({ x: c * step, y: r * step, value: v });
    }
  }
  return peaks;
}

/**
 * Paints stacked iso-bands: everything above level i gets colors[i + 1].
 * Regions above a higher level are nested inside lower ones, so painting
 * bottom-up with even-odd fills yields clean, gap-free vector bands.
 * Rings should already be refined (smoothed/simplified) at build time.
 */
export function fillBands(p: Painter, rings: Polyline[][], colors: string[]): void {
  rings.forEach((lines, i) => {
    if (!lines.length) return;
    p.fillStyle = colors[(i + 1) % colors.length];
    p.beginPath();
    for (const l of lines) tracePolyline(p, l);
    p.fill("evenodd");
  });
}
