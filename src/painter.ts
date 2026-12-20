/**
 * The subset of the Canvas 2D API that patterns are allowed to use. Both
 * `CanvasRenderingContext2D`/`OffscreenCanvasRenderingContext2D` and
 * `SvgPainter` satisfy it, so every vector pattern exports to PNG and SVG
 * from the same drawing code.
 */
export interface Painter {
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  globalAlpha: number;
  shadowBlur: number;
  shadowColor: string;
  save(): void;
  restore(): void;
  setLineDash(segments: number[]): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(rule?: CanvasFillRule): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  fillText(text: string, x: number, y: number): void;
}

export interface GradientStop {
  offset: number;
  color: string;
  alpha: number;
}

function rgba(hex: string, alpha: number): string {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const v = parseInt(h.slice(0, 6), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${alpha})`;
}

/** Fills a rect with a linear gradient on either a canvas or an SVG painter. */
export function fillLinearGradient(
  p: Painter,
  from: [number, number],
  to: [number, number],
  stops: GradientStop[],
  rect: [number, number, number, number],
): void {
  if (p instanceof SvgPainter) {
    p.gradientRect(from, to, stops, rect);
    return;
  }
  const ctx = p as unknown as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
  for (const s of stops) g.addColorStop(s.offset, rgba(s.color, s.alpha));
  ctx.fillStyle = g;
  ctx.fillRect(...rect);
}

interface SvgState {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  globalAlpha: number;
  shadowBlur: number;
  shadowColor: string;
  dash: number[];
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
}

const n = (v: number) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};

export class SvgPainter implements Painter {
  private state: SvgState = {
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
    shadowBlur: 0,
    shadowColor: "transparent",
    dash: [],
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
  };
  private gradients: string[] = [];
  private stack: SvgState[] = [];
  private d: string[] = [];
  private body: string[] = [];
  private filters = new Map<string, string>();

  constructor(
    private widthPt: number,
    private heightPt: number,
    private widthPx: number,
    private heightPx: number,
  ) {}

  get fillStyle() { return this.state.fillStyle; }
  set fillStyle(v: unknown) { this.state.fillStyle = String(v); }
  get strokeStyle() { return this.state.strokeStyle; }
  set strokeStyle(v: unknown) { this.state.strokeStyle = String(v); }
  get lineWidth() { return this.state.lineWidth; }
  set lineWidth(v: number) { this.state.lineWidth = v; }
  get lineCap() { return this.state.lineCap; }
  set lineCap(v: CanvasLineCap) { this.state.lineCap = v; }
  get lineJoin() { return this.state.lineJoin; }
  set lineJoin(v: CanvasLineJoin) { this.state.lineJoin = v; }
  get globalAlpha() { return this.state.globalAlpha; }
  set globalAlpha(v: number) { this.state.globalAlpha = v; }
  get shadowBlur() { return this.state.shadowBlur; }
  set shadowBlur(v: number) { this.state.shadowBlur = v; }
  get shadowColor() { return this.state.shadowColor; }
  set shadowColor(v: string) { this.state.shadowColor = v; }
  get font() { return this.state.font; }
  set font(v: string) { this.state.font = v; }
  get textAlign() { return this.state.textAlign; }
  set textAlign(v: CanvasTextAlign) { this.state.textAlign = v; }
  get textBaseline() { return this.state.textBaseline; }
  set textBaseline(v: CanvasTextBaseline) { this.state.textBaseline = v; }

  fillText(text: string, x: number, y: number) {
    const s = this.state;
    const size = /(\d+(?:\.\d+)?)px/.exec(s.font)?.[1] ?? "10";
    const weight = /^(\d{3}|bold)\b/.exec(s.font)?.[1];
    const family = s.font.replace(/^.*?\d+(?:\.\d+)?px\s*/, "").replace(/"/g, "'");
    const anchor = s.textAlign === "center" ? "middle" : s.textAlign === "right" || s.textAlign === "end" ? "end" : "start";
    const baseline =
      s.textBaseline === "middle" ? "central" : s.textBaseline === "top" || s.textBaseline === "hanging" ? "hanging" : "alphabetic";
    const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    this.body.push(
      `<text x="${n(x)}" y="${n(y)}" font-size="${n(Number(size))}" font-family="${family}"` +
        (weight ? ` font-weight="${weight}"` : "") +
        ` text-anchor="${anchor}" dominant-baseline="${baseline}" fill="${s.fillStyle}"${this.common()}>${esc}</text>`,
    );
  }

  gradientRect(from: [number, number], to: [number, number], stops: GradientStop[], rect: [number, number, number, number]) {
    const id = `grad${this.gradients.length}`;
    const st = stops
      .map((s) => `<stop offset="${n(s.offset)}" stop-color="${s.color}" stop-opacity="${n(s.alpha)}"/>`)
      .join("");
    this.gradients.push(
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(from[0])}" y1="${n(from[1])}" x2="${n(to[0])}" y2="${n(to[1])}">${st}</linearGradient>`,
    );
    const [x, y, w, h] = rect;
    this.body.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="url(#${id})"${this.common()}/>`);
  }

  save() { this.stack.push({ ...this.state, dash: [...this.state.dash] }); }
  restore() { const s = this.stack.pop(); if (s) this.state = s; }
  setLineDash(segments: number[]) { this.state.dash = [...segments]; }
  beginPath() { this.d = []; }
  closePath() { this.d.push("Z"); }
  moveTo(x: number, y: number) { this.d.push(`M${n(x)} ${n(y)}`); }
  lineTo(x: number, y: number) { this.d.push(`L${n(x)} ${n(y)}`); }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
    this.d.push(`Q${n(cx)} ${n(cy)} ${n(x)} ${n(y)}`);
  }
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) {
    this.d.push(`C${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(x)} ${n(y)}`);
  }
  arc(x: number, y: number, r: number, a0: number, a1: number) {
    const sweep = a1 - a0;
    const sx = x + r * Math.cos(a0);
    const sy = y + r * Math.sin(a0);
    this.d.push(`${this.d.length ? "L" : "M"}${n(sx)} ${n(sy)}`);
    if (Math.abs(sweep) >= Math.PI * 2 - 1e-6) {
      const mx = x - r * Math.cos(a0);
      const my = y - r * Math.sin(a0);
      this.d.push(`A${n(r)} ${n(r)} 0 1 1 ${n(mx)} ${n(my)}`);
      this.d.push(`A${n(r)} ${n(r)} 0 1 1 ${n(sx)} ${n(sy)}`);
    } else {
      const ex = x + r * Math.cos(a1);
      const ey = y + r * Math.sin(a1);
      const large = Math.abs(sweep) > Math.PI ? 1 : 0;
      this.d.push(`A${n(r)} ${n(r)} 0 ${large} 1 ${n(ex)} ${n(ey)}`);
    }
  }
  rect(x: number, y: number, w: number, h: number) {
    this.d.push(`M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`);
  }

  private common(): string {
    let a = "";
    if (this.state.globalAlpha < 1) a += ` opacity="${n(this.state.globalAlpha)}"`;
    if (this.state.shadowBlur > 0 && this.state.shadowColor !== "transparent") {
      a += ` filter="url(#${this.filterId()})"`;
    }
    return a;
  }

  private filterId(): string {
    const key = `${n(this.state.shadowBlur)}|${this.state.shadowColor}`;
    let id = this.filters.get(key);
    if (!id) {
      id = `glow${this.filters.size}`;
      this.filters.set(key, id);
    }
    return id;
  }

  fill(rule: CanvasFillRule = "nonzero") {
    if (!this.d.length) return;
    const r = rule === "evenodd" ? ` fill-rule="evenodd"` : "";
    this.body.push(`<path d="${this.d.join("")}" fill="${this.state.fillStyle}"${r}${this.common()}/>`);
  }

  stroke() {
    if (!this.d.length) return;
    const s = this.state;
    let a = ` fill="none" stroke="${s.strokeStyle}" stroke-width="${n(s.lineWidth)}"`;
    if (s.lineCap !== "butt") a += ` stroke-linecap="${s.lineCap}"`;
    if (s.lineJoin !== "miter") a += ` stroke-linejoin="${s.lineJoin}"`;
    if (s.dash.length) a += ` stroke-dasharray="${s.dash.map(n).join(" ")}"`;
    this.body.push(`<path d="${this.d.join("")}"${a}${this.common()}/>`);
  }

  fillRect(x: number, y: number, w: number, h: number) {
    this.body.push(
      `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${this.state.fillStyle}"${this.common()}/>`,
    );
  }

  toString(): string {
    const defs = [...this.filters.entries()].map(([key, id]) => {
      const [blur, color] = key.split("|");
      // shadowBlur is in device pixels (as on canvas); the SVG works in points.
      const sd = n(Number(blur) / 2 / (this.widthPx / this.widthPt));
      return (
        `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%">` +
        `<feGaussianBlur in="SourceAlpha" stdDeviation="${sd}" result="b"/>` +
        `<feFlood flood-color="${color}" result="c"/>` +
        `<feComposite in="c" in2="b" operator="in" result="g"/>` +
        `<feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
      );
    });
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.widthPx}" height="${this.heightPx}" ` +
      `viewBox="0 0 ${n(this.widthPt)} ${n(this.heightPt)}" shape-rendering="geometricPrecision">` +
      (defs.length || this.gradients.length ? `<defs>${defs.join("")}${this.gradients.join("")}</defs>` : "") +
      this.body.join("") +
      `</svg>`
    );
  }
}
