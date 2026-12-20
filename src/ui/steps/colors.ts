import { getPattern } from "../../patterns";
import { getTheme, resolveColors, THEMES } from "../../themes";
import { h } from "../dom";
import { cancelThumbs, paintBitmap, renderThumbs } from "../preview";
import { app, commit, currentJob } from "../store";
import type { StepView } from "./types";

export function createColorsStep(): StepView {
  let root: HTMLElement;
  let open = false;

  function roles() {
    const s = app.state;
    const pattern = getPattern(s.pattern);
    const overrides = s.overrides[pattern.id] ?? {};
    const colors = resolveColors(pattern, getTheme(s.theme), overrides);
    const wrap = h("div", { class: "roles" });
    for (const role of pattern.roles) {
      const row = h("div", { class: "role" + (overrides[role.key] ? " overridden" : "") });
      const picker = h("input", { type: "color", value: colors[role.key], "aria-label": `${role.label} color` });
      const hex = h("input", { type: "text", value: colors[role.key], maxLength: 7, spellcheck: false, autocapitalize: "off", "aria-label": `${role.label} hex` });
      const apply = (v: string) => {
        s.overrides[pattern.id] = { ...(s.overrides[pattern.id] ?? {}), [role.key]: v };
        picker.value = v;
        hex.value = v;
        row.classList.add("overridden");
        markCustom();
        commit();
      };
      picker.addEventListener("input", () => apply(picker.value));
      hex.addEventListener("change", () => {
        const v = hex.value.trim().toLowerCase();
        if (/^#?[0-9a-f]{6}$/.test(v)) apply(v.startsWith("#") ? v : `#${v}`);
        else hex.value = picker.value;
      });
      const reset = h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          title: "Back to template color",
          "aria-label": `Reset ${role.label}`,
          onclick: () => {
            const o = { ...(s.overrides[pattern.id] ?? {}) };
            delete o[role.key];
            s.overrides[pattern.id] = o;
            commit();
            render(root);
          },
        },
        "↺",
      );
      row.append(picker, h("span", { class: "role-label" }, role.label), hex, reset);
      wrap.append(row);
    }
    return wrap;
  }

  function markCustom() {
    const custom = Object.keys(app.state.overrides[app.state.pattern] ?? {}).length > 0;
    root.querySelector(".custom-badge")?.toggleAttribute("hidden", !custom);
  }

  function render(r: HTMLElement) {
    root = r;
    root.innerHTML = "";
    const s = app.state;
    root.append(
      h("h2", { class: "step-title" }, "Choose colors"),
      h("p", { class: "step-sub" }, "Start from a template. You can fine-tune every element below."),
    );
    const grid = h("div", { class: "theme-grid" + (s.width > s.height ? " landscape" : "") });
    const canvases: HTMLCanvasElement[] = [];
    const aspect = `${s.width} / ${Math.min(s.height, s.width * 1.6)}`;
    for (const t of THEMES) {
      const canvas = h("canvas", { style: `aspect-ratio: ${aspect}` });
      canvases.push(canvas);
      const selected = s.theme === t.id;
      const dots = h("span", { class: "dots" }, ...(["bg", "ink", "ink2", "accent"] as const).map((k) => h("i", { style: `background:${t.palette[k]}` })));
      const card = h(
        "button",
        {
          type: "button",
          class: "theme" + (selected ? " selected" : ""),
          "aria-pressed": String(selected),
          onclick: () => {
            s.theme = t.id;
            delete s.overrides[s.pattern];
            commit();
            render(root);
          },
        },
        canvas,
        h("span", { class: "meta" }, h("span", null, t.name), dots),
      );
      grid.append(card);
    }
    root.append(grid);

    const details = h(
      "details",
      { class: "drawer", open, ontoggle: (e: Event) => (open = (e.target as HTMLDetailsElement).open) },
      h("summary", null, "Customize colors", h("span", { class: "badge custom-badge", hidden: true }, "Customized")),
      roles(),
      h(
        "button",
        {
          type: "button",
          class: "link",
          onclick: () => {
            delete s.overrides[s.pattern];
            commit();
            render(root);
          },
        },
        "Reset to template",
      ),
    );
    root.append(details);
    markCustom();

    requestAnimationFrame(() => {
      const pattern = getPattern(s.pattern);
      const width = canvases[0]?.clientWidth || 120;
      void renderThumbs(currentJob(), THEMES.map((t) => resolveColors(pattern, t)), width).then((bmps) => {
        bmps?.forEach((b, i) => canvases[i]?.isConnected && paintBitmap(canvases[i], b));
      });
    });
  }

  return { render, ready: () => ({ ok: true }), leave: cancelThumbs };
}
