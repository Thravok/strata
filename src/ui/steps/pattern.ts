import { defaultParams, PATTERNS } from "../../patterns";
import type { Pattern } from "../../patterns/types";
import { getTheme, resolveColors } from "../../themes";
import { h } from "../dom";
import { cancelThumbs, paintBitmap, renderThumbs } from "../preview";
import { app, commit, currentJob } from "../store";
import type { StepView } from "./types";

/** Colors a pattern card shows: the pattern's own template when picking it would apply one. */
function cardColors(p: Pattern) {
  const s = app.state;
  const overrides = s.overrides[p.id];
  const theme = p.defaultTheme && !overrides ? p.defaultTheme : s.theme;
  return resolveColors(p, getTheme(theme), overrides);
}

export function choosePattern(p: Pattern) {
  const s = app.state;
  s.pattern = p.id;
  if (p.defaultTheme && !s.overrides[p.id]) s.theme = p.defaultTheme;
}

export function createPatternStep(): StepView {
  let observer: IntersectionObserver | undefined;

  return {
    render(root) {
      root.innerHTML = "";
      root.append(
        h("h2", { class: "step-title" }, "Pick a style"),
        h(
          "p",
          { class: "step-sub" },
          app.state.sized
            ? "Every pattern is generated fresh for your screen. Previews show a close-up at real line weight."
            : "Start with a pattern, then choose colors and your device. Every wallpaper is generated fresh, pixel-exact for your screen.",
        ),
      );
      const landscape = app.state.width > app.state.height;
      const grid = h("div", { class: "pattern-grid" + (landscape ? " landscape" : "") });
      observer?.disconnect();
      observer = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            observer!.unobserve(e.target);
            const canvas = e.target as HTMLCanvasElement;
            const p = PATTERNS.find((x) => x.id === canvas.dataset.pattern)!;
            const job = { ...currentJob(), pattern: p.id, params: { ...defaultParams(p), ...(app.state.params[p.id] ?? {}) } };
            void renderThumbs(job, [cardColors(p)], canvas.clientWidth || 160).then((bmps) => bmps && paintBitmap(canvas, bmps[0]));
          }
        },
        { rootMargin: "200px" },
      );
      const aspect = `${app.state.width} / ${Math.min(app.state.height, app.state.width * 1.6)}`;
      for (const p of PATTERNS) {
        const selected = app.state.pattern === p.id;
        const canvas = h("canvas", { dataset: { pattern: p.id }, style: `aspect-ratio: ${aspect}` });
        const card = h(
          "button",
          {
            type: "button",
            class: "pattern-card" + (selected ? " selected" : ""),
            "aria-pressed": String(selected),
            onclick: () => {
              choosePattern(p);
              grid.querySelectorAll(".pattern-card").forEach((c) => c.classList.toggle("selected", c === card));
              grid.querySelectorAll(".pattern-card").forEach((c) => c.setAttribute("aria-pressed", String(c === card)));
              commit();
            },
          },
          canvas,
          h("span", { class: "pattern-name" }, p.name, p.kind === "raster" && h("span", { class: "badge", title: "Computed per pixel; PNG only" }, "PNG")),
          h("span", { class: "pattern-sub" }, `Inspired by ${p.inspiredBy}`),
        );
        grid.append(card);
        observer.observe(canvas);
      }
      root.append(grid);
    },
    ready: () => ({ ok: true }),
    leave() {
      observer?.disconnect();
      cancelThumbs();
    },
  };
}
