import { makeTerrain, mulberry32 } from "../noise";
import { bool, lineWidth, mixHex, num, snapEdge, type VectorPattern } from "./types";

type EndKind = "none" | "via" | "pad";

interface Trace {
  pts: number[];
  hot: boolean;
  power: boolean;
  start: EndKind;
  end: EndKind;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Chip extends Rect {
  pins: Rect[];
  label: string;
  pin1: [number, number];
}

interface Passive extends Rect {
  pads: Rect[];
  label: string;
  vertical: boolean;
}

interface CircuitGeometry {
  pitch: number;
  traces: Trace[];
  chips: Chip[];
  passives: Passive[];
  stitches: number[];
}

// 0 E, 1 SE, 2 S, 3 SW, 4 W, 5 NW, 6 N, 7 NE (y grows downward).
const DIRS = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];

function perp(d: number): [number, number] {
  const [dx, dy] = DIRS[d];
  const len = Math.hypot(dx, dy);
  return [-dy / len, dx / len];
}

export const circuit: VectorPattern<CircuitGeometry> = {
  kind: "vector",
  id: "circuit",
  name: "Circuit",
  inspiredBy: "Dark Circuit / Short Circuit / Glow Circuit",
  roles: [
    { key: "background", label: "Board", from: "bg" },
    { key: "trace", label: "Traces", from: "ink2" },
    { key: "highlight", label: "Hot buses", from: "accent" },
    { key: "via", label: "Pads & vias", from: "ink" },
    { key: "chip", label: "Chip bodies", from: "muted" },
    { key: "silk", label: "Silkscreen", from: "accent2" },
  ],
  params: [
    { key: "pitch", label: "Trace pitch", type: "range", min: 5, max: 30, step: 0.5, default: 10, unit: "pt" },
    { key: "density", label: "Routing density", primary: true, type: "range", min: 0.1, max: 1, step: 0.05, default: 0.7 },
    { key: "busWidth", label: "Max bus width", type: "range", min: 1, max: 12, step: 1, default: 6 },
    { key: "turn", label: "Bends", type: "range", min: 0, max: 0.4, step: 0.01, default: 0.09 },
    { key: "chips", label: "Chips", primary: true, type: "range", min: 0, max: 14, step: 1, default: 4 },
    { key: "passives", label: "Resistors & caps", type: "range", min: 0, max: 1, step: 0.05, default: 0.4 },
    { key: "stitching", label: "Ground stitching", type: "range", min: 0, max: 1, step: 0.05, default: 0.35 },
    { key: "hot", label: "Hot buses", primary: true, type: "range", min: 0, max: 0.6, step: 0.02, default: 0.12 },
    { key: "width", label: "Trace width", type: "range", min: 0.3, max: 3, step: 0.05, default: 0.9, unit: "pt" },
    { key: "labels", label: "Silkscreen labels", type: "toggle", default: true },
    { key: "glow", label: "Glow", primary: true, type: "toggle", default: false },
    { key: "glowSize", label: "Glow radius", type: "range", min: 1, max: 30, step: 1, default: 7, unit: "pt" },
  ],

  build({ wPt, hPt, seed, params }) {
    const rand = mulberry32(seed ^ 0xc1c1);
    const pitch = num(params, "pitch");
    const margin = 3;
    const cols = Math.ceil(wPt / pitch) + margin * 2;
    const rows = Math.ceil(hPt / pitch) + margin * 2;
    const ox = -margin * pitch;
    const oy = -margin * pitch;
    const px = (c: number) => ox + c * pitch;
    const py = (r: number) => oy + r * pitch;
    const occ = new Uint8Array(cols * rows);
    const inGrid = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows;
    const free = (c: number, r: number) => inGrid(c, r) && !occ[r * cols + c];
    const mark = (c: number, r: number) => inGrid(c, r) && (occ[r * cols + c] = 1);
    const viewC0 = margin + 1;
    const viewR0 = margin + 1;
    const viewC1 = cols - margin - 2;
    const viewR1 = rows - margin - 2;

    const traces: Trace[] = [];
    const chips: Chip[] = [];
    const passives: Passive[] = [];
    const turn = num(params, "turn");
    const hotP = num(params, "hot");
    const maxBus = num(params, "busWidth");

    /**
     * Routes `ks.length` parallel traces that follow one lead path, offset
     * perpendicular to it with mitered corners so spacing stays one pitch
     * through 45° bends. The bus is truncated before its first collision.
     */
    const routeBus = (
      lc: number,
      lr: number,
      dir: number,
      count: number,
      opts: { prefix?: [number, number][]; start: EndKind; minLen: number; maxLen: number; minKeep?: number },
    ): boolean => {
      const cells: [number, number][] = [[lc, lr]];
      const dirs: number[] = [];
      let c = lc;
      let r = lr;
      let run = 0;
      const len = opts.minLen + Math.floor(rand() * (opts.maxLen - opts.minLen));
      for (let s = 0; s < len; s++) {
        if (run >= 3 && rand() < turn) {
          dir = (dir + (rand() < 0.5 ? 1 : 7)) & 7;
          run = 0;
        }
        c += DIRS[dir][0];
        r += DIRS[dir][1];
        if (!inGrid(c, r)) break;
        cells.push([c, r]);
        dirs.push(dir);
        run++;
      }
      if (dirs.length < 1) return false;

      const n = cells.length;
      const verts: [number, number][][] = Array.from({ length: count }, () => []);
      for (let i = 0; i < n; i++) {
        const nIn = perp(dirs[Math.max(0, i - 1)]);
        const nOut = perp(dirs[Math.min(dirs.length - 1, i)]);
        let mx = nIn[0] + nOut[0];
        let my = nIn[1] + nOut[1];
        const ml = Math.hypot(mx, my) || 1;
        mx /= ml;
        my /= ml;
        const scale = 1 / (mx * nIn[0] + my * nIn[1]);
        for (let k = 0; k < count; k++) {
          const d = k * pitch * scale;
          verts[k].push([px(cells[i][0]) + mx * d, py(cells[i][1]) + my * d]);
        }
      }

      const cellOf = (x: number, y: number): [number, number] => [Math.round((x - ox) / pitch), Math.round((y - oy) / pitch)];
      const touched: number[] = [];
      let accepted = 0;
      outer: for (let i = 0; i < n; i++) {
        const seg: number[] = [];
        for (let k = 0; k < count; k++) {
          const [x1, y1] = verts[k][i];
          const samples: [number, number][] = [[x1, y1]];
          if (i > 0) {
            const [x0, y0] = verts[k][i - 1];
            for (const t of [0.34, 0.67]) samples.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
          }
          for (const [x, y] of samples) {
            const [cc, rr] = cellOf(x, y);
            if (!free(cc, rr)) break outer;
            seg.push(cc, rr);
          }
        }
        touched.push(...seg);
        accepted = i + 1;
      }
      if (accepted < (opts.minKeep ?? 3)) return false;
      for (let i = 0; i < touched.length; i += 2) mark(touched[i], touched[i + 1]);

      const hot = rand() < hotP;
      const power = count === 1 && rand() < 0.12;
      for (let k = 0; k < count; k++) {
        const pts: number[] = [];
        const pre = opts.prefix?.[k];
        if (pre) pts.push(pre[0], pre[1]);
        const vs = verts[k].slice(0, accepted);
        for (let i = 0; i < vs.length; i++) {
          if (i > 0 && i < vs.length - 1) {
            const a = vs[i - 1], b = vs[i], d = vs[i + 1];
            const cross = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]);
            if (Math.abs(cross) < 1e-6) continue;
          }
          pts.push(vs[i][0], vs[i][1]);
        }
        traces.push({ pts, hot, power, start: pre ? "none" : opts.start, end: rand() < 0.85 ? "via" : "pad" });
      }
      return true;
    };

    // Chips with buses fanning out of their pins.
    const nChips = num(params, "chips");
    for (let i = 0, tries = 0; i < nChips && tries < 300; tries++) {
      const w = 4 + Math.floor(rand() * 9);
      const h = 4 + Math.floor(rand() * 7);
      const c0 = viewC0 + 2 + Math.floor(rand() * Math.max(1, viewC1 - viewC0 - w - 4));
      const r0 = viewR0 + 2 + Math.floor(rand() * Math.max(1, viewR1 - viewR0 - h - 4));
      let ok = true;
      for (let r = r0 - 3; r <= r0 + h + 3 && ok; r++) for (let c = c0 - 3; c <= c0 + w + 3; c++) if (!free(c, r)) ok = false;
      if (!ok) continue;
      for (let r = r0 - 1; r <= r0 + h + 1; r++) for (let c = c0 - 1; c <= c0 + w + 1; c++) mark(c, r);
      i++;

      const body: Rect = { x: px(c0) - pitch * 0.15, y: py(r0) - pitch * 0.15, w: w * pitch + pitch * 0.3, h: h * pitch + pitch * 0.3 };
      const pins: Rect[] = [];
      const pinW = pitch * 0.42;
      // Pins reach from the body edge to the pin-ring cell where traces start.
      const pinL = pitch * 1.6;
      type Side = { dir: number; pins: [number, number][] };
      const sides: Side[] = [
        { dir: 6, pins: [] }, { dir: 2, pins: [] }, { dir: 4, pins: [] }, { dir: 0, pins: [] },
      ];
      for (let c = c0 + 1; c < c0 + w; c++) {
        sides[0].pins.push([c, r0 - 1]);
        sides[1].pins.push([c, r0 + h + 1]);
        pins.push({ x: px(c) - pinW / 2, y: body.y - pinL * 0.55, w: pinW, h: pinL * 0.55 });
        pins.push({ x: px(c) - pinW / 2, y: body.y + body.h, w: pinW, h: pinL * 0.55 });
      }
      for (let r = r0 + 1; r < r0 + h; r++) {
        sides[2].pins.push([c0 - 1, r]);
        sides[3].pins.push([c0 + w + 1, r]);
        pins.push({ x: body.x - pinL * 0.55, y: py(r) - pinW / 2, w: pinL * 0.55, h: pinW });
        pins.push({ x: body.x + body.w, y: py(r) - pinW / 2, w: pinL * 0.55, h: pinW });
      }
      chips.push({ ...body, pins, label: `U${chips.length + 1}`, pin1: [body.x + pitch * 0.55, body.y + pitch * 0.55] });

      for (const side of sides) {
        const [dx, dy] = DIRS[side.dir];
        const [nx, ny] = perp(side.dir);
        let idx = 0;
        while (idx < side.pins.length) {
          const size = Math.min(side.pins.length - idx, 1 + Math.floor(rand() * maxBus));
          const group = side.pins.slice(idx, idx + size);
          idx += size + (rand() < 0.5 ? 1 : 0);
          if (rand() > 0.85) continue;
          group.sort((a, b) => a[0] * nx + a[1] * ny - (b[0] * nx + b[1] * ny));
          const [lc, lr] = group[0];
          routeBus(lc + dx, lr + dy, side.dir, group.length, {
            prefix: group.map(([c, r]) => [px(c), py(r)] as [number, number]),
            start: "none",
            minLen: 4,
            maxLen: 70,
          });
        }
      }
    }

    // Surface-mount resistors/capacitors with short traces off each pad.
    const nPassive = Math.floor(((viewC1 - viewC0) * (viewR1 - viewR0) * num(params, "passives")) / 260);
    let rCount = 0;
    let cCount = 0;
    for (let i = 0; i < nPassive * 6 && passives.length < nPassive; i++) {
      const vertical = rand() < 0.4;
      const c = viewC0 + Math.floor(rand() * (viewC1 - viewC0 - 2));
      const r = viewR0 + Math.floor(rand() * (viewR1 - viewR0 - 2));
      const cells: [number, number][] = vertical ? [[c, r], [c, r + 1]] : [[c, r], [c + 1, r]];
      let ok = true;
      for (const [cc, rr] of cells) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!free(cc + dx, rr + dy)) ok = false;
      if (!ok) continue;
      for (const [cc, rr] of cells) mark(cc, rr);
      const pad = pitch * 0.55;
      const pads = cells.map(([cc, rr]) => ({ x: px(cc) - pad / 2, y: py(rr) - pad / 2, w: pad, h: pad }));
      const isR = rand() < 0.55;
      const label = isR ? `R${++rCount}` : `C${++cCount}`;
      const x0 = Math.min(pads[0].x, pads[1].x) - pitch * 0.15;
      const y0 = Math.min(pads[0].y, pads[1].y) - pitch * 0.15;
      const x1 = Math.max(pads[0].x, pads[1].x) + pad + pitch * 0.15;
      const y1 = Math.max(pads[0].y, pads[1].y) + pad + pitch * 0.15;
      passives.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, pads, label, vertical });
      const [a, b] = cells;
      const dA = vertical ? 6 : 4;
      const dB = vertical ? 2 : 0;
      routeBus(a[0] + DIRS[dA][0], a[1] + DIRS[dA][1], dA, 1, { prefix: [[px(a[0]), py(a[1])]], start: "none", minLen: 2, maxLen: 30 });
      routeBus(b[0] + DIRS[dB][0], b[1] + DIRS[dB][1], dB, 1, { prefix: [[px(b[0]), py(b[1])]], start: "none", minLen: 2, maxLen: 30 });
    }

    // Free-standing buses and single traces fill the rest of the board.
    const attempts = Math.floor((cols * rows * num(params, "density")) / 9);
    for (let i = 0; i < attempts; i++) {
      const c = Math.floor(rand() * cols);
      const r = Math.floor(rand() * rows);
      const count = rand() < 0.45 ? 1 : 1 + Math.floor(rand() * maxBus);
      routeBus(c, r, Math.floor(rand() * 4) * 2, count, {
        start: rand() < 0.7 ? "via" : "pad",
        minLen: count > 1 ? 12 : 4,
        maxLen: 70,
        minKeep: count > 1 ? 9 : 4,
      });
    }

    // Ground stitching: a sparse via lattice in empty regions of the pour.
    const stitches: number[] = [];
    const stitching = num(params, "stitching");
    if (stitching > 0) {
      const noise = makeTerrain(rand, { size: 260, octaves: 2, roughness: 0.5, warp: 0.3 });
      for (let r = 1; r < rows - 1; r += 2) {
        for (let c = 1 + ((r >> 1) & 1); c < cols - 1; c += 2) {
          if (noise(px(c), py(r)) < 0.45 - stitching * 0.9) continue;
          let ok = true;
          for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!free(c + dx, r + dy)) ok = false;
          if (ok) stitches.push(px(c), py(r));
        }
      }
    }
    return { pitch, traces, chips, passives, stitches };
  },

  paint(p, g, c, { k, wPt, hPt, params }) {
    p.fillStyle = c.background;
    p.fillRect(0, 0, wPt, hPt);
    const pitch = g.pitch;
    const tw = lineWidth(num(params, "width"), k);
    const glow = bool(params, "glow") ? num(params, "glowSize") * k : 0;
    const viaR = pitch * 0.3;
    const holeR = pitch * 0.12;
    p.lineCap = "round";
    p.lineJoin = "round";

    if (g.stitches.length) {
      p.fillStyle = mixHex(c.background, c.via, 0.28);
      p.beginPath();
      const sr = pitch * 0.14;
      for (let i = 0; i < g.stitches.length; i += 2) {
        p.moveTo(g.stitches[i] + sr, g.stitches[i + 1]);
        p.arc(g.stitches[i], g.stitches[i + 1], sr, 0, Math.PI * 2);
      }
      p.fill();
    }

    const strokeSet = (filter: (t: Trace) => boolean, color: string, width: number, blur: number) => {
      const set = g.traces.filter(filter);
      if (!set.length) return;
      p.save();
      p.strokeStyle = color;
      p.lineWidth = width;
      if (blur) {
        p.shadowBlur = blur;
        p.shadowColor = color;
      }
      p.beginPath();
      for (const t of set) {
        p.moveTo(t.pts[0], t.pts[1]);
        for (let i = 2; i < t.pts.length; i += 2) p.lineTo(t.pts[i], t.pts[i + 1]);
      }
      p.stroke();
      p.restore();
    };
    strokeSet((t) => !t.hot && !t.power, c.trace, tw, glow * 0.6);
    strokeSet((t) => !t.hot && t.power, c.trace, Math.max(tw * 2.4, lineWidth(pitch * 0.32, k)), glow * 0.6);
    strokeSet((t) => t.hot && !t.power, c.highlight, tw, glow * 1.4);
    strokeSet((t) => t.hot && t.power, c.highlight, Math.max(tw * 2.4, lineWidth(pitch * 0.32, k)), glow * 1.4);

    const ends = (kind: EndKind) => {
      const out: [number, number, boolean][] = [];
      for (const t of g.traces) {
        if (t.start === kind) out.push([t.pts[0], t.pts[1], t.hot]);
        if (t.end === kind) out.push([t.pts[t.pts.length - 2], t.pts[t.pts.length - 1], t.hot]);
      }
      return out;
    };

    p.save();
    if (glow) {
      p.shadowBlur = glow;
      p.shadowColor = c.via;
    }
    p.fillStyle = c.via;
    p.beginPath();
    for (const [x, y] of ends("via")) {
      p.moveTo(x + viaR, y);
      p.arc(x, y, viaR, 0, Math.PI * 2);
    }
    const padS = pitch * 0.62;
    for (const [x, y] of ends("pad")) p.rect(x - padS / 2, y - padS / 2, padS, padS);
    p.fill();
    p.restore();
    p.fillStyle = c.background;
    p.beginPath();
    for (const [x, y] of ends("via")) {
      p.moveTo(x + holeR, y);
      p.arc(x, y, holeR, 0, Math.PI * 2);
    }
    p.fill();

    const silkW = lineWidth(Math.max(0.4, pitch * 0.06), k);
    const labels = bool(params, "labels");
    const fontSize = Math.max(4, pitch * 0.62);
    p.font = `600 ${fontSize}px ui-monospace, Menlo, monospace`;

    for (const ch of g.chips) {
      p.fillStyle = c.via;
      p.beginPath();
      for (const pin of ch.pins) p.rect(pin.x, pin.y, pin.w, pin.h);
      p.fill();
      p.fillStyle = c.chip;
      p.fillRect(snapEdge(ch.x, k), snapEdge(ch.y, k), snapEdge(ch.x + ch.w, k) - snapEdge(ch.x, k), snapEdge(ch.y + ch.h, k) - snapEdge(ch.y, k));
      p.strokeStyle = c.silk;
      p.lineWidth = silkW;
      const m = pitch * 0.9;
      p.beginPath();
      p.rect(ch.x - m, ch.y - m, ch.w + m * 2, ch.h + m * 2);
      p.stroke();
      p.fillStyle = c.silk;
      p.beginPath();
      p.moveTo(ch.pin1[0] + pitch * 0.18, ch.pin1[1]);
      p.arc(ch.pin1[0], ch.pin1[1], pitch * 0.18, 0, Math.PI * 2);
      p.fill();
      if (labels) {
        p.textAlign = "left";
        p.textBaseline = "bottom";
        p.fillText(ch.label, ch.x - m, ch.y - m - pitch * 0.2);
      }
    }

    for (const pa of g.passives) {
      p.fillStyle = c.chip;
      const inset = pitch * 0.12;
      p.fillRect(pa.x + inset, pa.y + inset, pa.w - inset * 2, pa.h - inset * 2);
      p.fillStyle = c.via;
      p.beginPath();
      for (const pad of pa.pads) p.rect(pad.x, pad.y, pad.w, pad.h);
      p.fill();
      p.strokeStyle = c.silk;
      p.lineWidth = silkW;
      p.beginPath();
      p.rect(pa.x - pitch * 0.12, pa.y - pitch * 0.12, pa.w + pitch * 0.24, pa.h + pitch * 0.24);
      p.stroke();
      if (labels) {
        p.fillStyle = c.silk;
        if (pa.vertical) {
          p.textAlign = "left";
          p.textBaseline = "middle";
          p.fillText(pa.label, pa.x + pa.w + pitch * 0.35, pa.y + pa.h / 2);
        } else {
          p.textAlign = "center";
          p.textBaseline = "bottom";
          p.fillText(pa.label, pa.x + pa.w / 2, pa.y - pitch * 0.3);
        }
      }
    }
  },
};
