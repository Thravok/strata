import { defaultParams, getPattern } from "../../patterns";
import { primaryKeys, type ParamDef } from "../../patterns/types";
import { paramsFor, randomSeed } from "../../state";
import { debounce, h } from "../dom";
import { app, commit } from "../store";
import type { StepView } from "./types";

export function createTuneStep(): StepView {
  let root: HTMLElement;
  let moreOpen = false;
  const commitSoon = debounce(() => commit(), 40);

  function control(def: ParamDef) {
    const s = app.state;
    const pattern = getPattern(s.pattern);
    const value = paramsFor(s)[def.key];
    const set = (v: number | boolean | string, now = true) => {
      s.params[pattern.id] = { ...paramsFor(s), [def.key]: v };
      if (now) commit();
      else commitSoon();
    };
    if (def.type === "toggle") {
      const cb = h("input", { type: "checkbox", role: "switch", checked: Boolean(value), onchange: (e: Event) => set((e.target as HTMLInputElement).checked) });
      return h("label", { class: "param toggle" }, h("span", null, def.label), cb);
    }
    if (def.type === "select") {
      return h(
        "label",
        { class: "param" },
        h("span", { class: "top" }, def.label),
        h(
          "select",
          { onchange: (e: Event) => set((e.target as HTMLSelectElement).value) },
          ...def.options.map((o) => h("option", { value: o.value, selected: o.value === value }, o.label)),
        ),
      );
    }
    const fmt = (v: number) => `${Number(v.toFixed(3))}${def.unit ?? ""}`;
    const out = h("output", null, fmt(Number(value)));
    const range = h("input", {
      type: "range",
      min: String(def.min),
      max: String(def.max),
      step: String(def.step),
      value: String(value),
      "aria-label": def.label,
      oninput: (e: Event) => {
        const v = Number((e.target as HTMLInputElement).value);
        out.textContent = fmt(v);
        set(v, false);
      },
    });
    return h("label", { class: "param" }, h("span", { class: "top" }, def.label, out), range);
  }

  function render(r: HTMLElement) {
    root = r;
    root.innerHTML = "";
    const s = app.state;
    const pattern = getPattern(s.pattern);
    const primary = primaryKeys(pattern.params);

    const seed = h("input", {
      type: "text",
      value: s.seed,
      spellcheck: false,
      autocapitalize: "off",
      "aria-label": "Seed",
      oninput: (e: Event) => {
        s.seed = (e.target as HTMLInputElement).value || "seed";
        commitSoon();
      },
    });
    const portrait = s.height > s.width;
    const orient = (want: "portrait" | "landscape") =>
      h(
        "button",
        {
          type: "button",
          class: (want === "portrait") === portrait ? "active" : "",
          onclick: () => {
            if ((want === "portrait") === portrait) return;
            [s.width, s.height] = [s.height, s.width];
            commit({ step: true });
          },
        },
        want === "portrait" ? "Portrait" : "Landscape",
      );

    root.append(
      h("h2", { class: "step-title" }, "Fine-tune"),
      h("p", { class: "step-sub" }, `Shuffle for a new random ${pattern.name.toLowerCase()} layout, or adjust the details.`),
      h(
        "div",
        { class: "shuffle-row" },
        h(
          "button",
          {
            type: "button",
            class: "primary shuffle",
            onclick: () => {
              s.seed = randomSeed();
              seed.value = s.seed;
              commit();
            },
          },
          "Shuffle",
        ),
        h("label", { class: "field seed" }, h("span", null, "Seed"), seed),
      ),
      h("div", { class: "seg", role: "group", "aria-label": "Orientation" }, orient("portrait"), orient("landscape")),
    );

    const main = h("div", { class: "params" }, ...pattern.params.filter((d) => primary.has(d.key)).map(control));
    root.append(main);
    const rest = pattern.params.filter((d) => !primary.has(d.key));
    if (rest.length) {
      root.append(
        h(
          "details",
          { class: "drawer", open: moreOpen, ontoggle: (e: Event) => (moreOpen = (e.target as HTMLDetailsElement).open) },
          h("summary", null, `More options (${rest.length})`),
          h("div", { class: "params" }, ...rest.map(control)),
        ),
      );
    }
    root.append(
      h(
        "button",
        {
          type: "button",
          class: "link",
          onclick: () => {
            s.params[pattern.id] = defaultParams(pattern);
            commit();
            render(root);
          },
        },
        "Reset pattern settings",
      ),
    );
  }

  return { render, ready: () => ({ ok: true }) };
}
