import {
  ANDROID_BRANDS,
  CATEGORY_LABEL,
  detectDevice,
  devicesFor,
  getDevice,
  searchDevices,
  type Category,
  type Detected,
  type Device,
  type Platform,
} from "../../devices";
import { h } from "../dom";
import { app, commit } from "../store";
import type { StepView, WizardApi } from "./types";

type View =
  | { level: "platform" }
  | { level: "groups"; platform: Platform }
  | { level: "models"; platform: Platform; group: string }
  | { level: "manual"; prev: View };

interface Group {
  key: string;
  label: string;
  sub: string;
  icon: string;
  match: (d: Device) => boolean;
}

const ICONS: Record<string, string> = {
  apple:
    '<path d="M16 9c1.5-2.5 4-3 4-3s.3 2.6-1.6 4.2M12.5 10.5c2 0 2.6 1 3.5 1s1.7-1 3.6-1c2.7 0 4.4 2.6 4.4 6.2 0 4.6-3 8.8-5 8.8-1.4 0-1.8-.8-3-.8s-1.6.8-3 .8c-2 0-5-4.2-5-8.8 0-3.6 1.8-6.2 4.5-6.2z"/>',
  android:
    '<path d="M8 19a8 8 0 0 1 16 0zM11 12l-2-3M21 12l2-3"/><circle cx="13" cy="16" r=".9" fill="currentColor"/><circle cx="19" cy="16" r=".9" fill="currentColor"/><path d="M8 21h16v4a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2z"/>',
  other: '<rect x="4" y="7" width="24" height="15" rx="2"/><path d="M12 26h8M16 22v4"/>',
  phone: '<rect x="10" y="4" width="12" height="24" rx="3"/><path d="M14.5 7h3"/>',
  tablet: '<rect x="7" y="4" width="18" height="24" rx="2.5"/><path d="M15 25h2"/>',
  laptop: '<rect x="7" y="7" width="18" height="12" rx="1.5"/><path d="M4 23h24l-2-4H6z"/>',
  desktop: '<rect x="4" y="6" width="24" height="16" rx="2"/><path d="M13 22l-1 5h8l-1-5"/>',
  monitor: '<rect x="3" y="7" width="26" height="14" rx="1.5"/><path d="M12 26h8M16 21v5"/>',
  handheld: '<rect x="3" y="10" width="26" height="12" rx="6"/><path d="M9 14v4M7 16h4"/><circle cx="22" cy="15" r="1"/><circle cx="24.5" cy="17.5" r="1"/>',
  brand: '<circle cx="16" cy="16" r="11"/>',
};

const icon = (name: string) => {
  const span = h("span", { class: "icon", "aria-hidden": "true" });
  span.innerHTML = `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] ?? ICONS.brand}</svg>`;
  return span;
};

const PLATFORMS: { id: Platform; label: string; sub: string }[] = [
  { id: "apple", label: "Apple", sub: "iPhone, iPad, Mac" },
  { id: "android", label: "Android", sub: "Samsung, Pixel, OnePlus and more" },
  { id: "other", label: "Windows & other", sub: "Laptops, monitors, handhelds" },
];

const APPLE_GROUPS: [Category, string][] = [
  ["phone", "iPhone"],
  ["tablet", "iPad"],
  ["laptop", "MacBook"],
  ["desktop", "iMac & displays"],
];

function groupsFor(platform: Platform): Group[] {
  const list = devicesFor(platform);
  const count = (f: (d: Device) => boolean) => `${list.filter(f).length} models`;
  if (platform === "android") {
    return ANDROID_BRANDS.map((brand) => {
      const match = (d: Device) => d.brand === brand;
      return { key: brand, label: brand, sub: count(match), icon: "brand", match };
    });
  }
  const cats: [Category, string][] =
    platform === "apple" ? APPLE_GROUPS : (["laptop", "monitor", "handheld"] as Category[]).map((c) => [c, CATEGORY_LABEL[c]]);
  return cats.map(([cat, label]) => {
    const match = (d: Device) => d.category === cat;
    return { key: cat, label, sub: count(match), icon: cat, match };
  });
}

function groupOf(d: Device): string {
  return d.platform === "android" ? d.brand : d.category;
}

const platformLabel = (p: Platform) => PLATFORMS.find((x) => x.id === p)!.label;

const SCALES = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.625, 2.75, 3, 3.5, 4];

export function createDeviceStep(api: WizardApi): StepView {
  const picked = getDevice(app.state.deviceId);
  let view: View = picked ? { level: "models", platform: picked.platform, group: groupOf(picked) } : { level: "platform" };
  let query = "";
  let detected: Detected | undefined;
  let root: HTMLElement;
  let body: HTMLElement;
  const manual = { w: app.state.width, h: app.state.height, scale: app.state.scale };

  const setView = (v: View) => {
    view = v;
    query = "";
    render(root);
    api.refreshChrome();
    root.closest(".step-pane")?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  };

  const choose = (d: Device) => {
    Object.assign(app.state, { deviceId: d.id, width: d.w, height: d.h, scale: d.scale, sized: true });
    commit();
    api.next();
  };

  const useSize = (w: number, hgt: number, scale: number) => {
    Object.assign(app.state, { deviceId: undefined, width: w, height: hgt, scale, sized: true });
    commit();
    api.next();
  };

  const manualValid = () => manual.w >= 64 && manual.h >= 64 && manual.w <= 16384 && manual.h <= 16384 && manual.scale > 0;

  function deviceRow(d: Device) {
    const selected = app.state.deviceId === d.id;
    return h(
      "button",
      { type: "button", class: "device-row" + (selected ? " selected" : ""), onclick: () => choose(d), "aria-pressed": String(selected) },
      h(
        "span",
        { class: "device-name" },
        d.name,
        d.estimated && h("span", { class: "badge approx", title: "Resolution not confirmed yet; based on the previous model" }, "approx."),
      ),
      h("span", { class: "device-meta" }, `${d.w} × ${d.h} · @${d.scale}x · ${d.year}`),
      selected && h("span", { class: "check", "aria-hidden": "true" }, "✓"),
    );
  }

  const cantFind = () =>
    h(
      "button",
      { type: "button", class: "link cant-find", onclick: () => setView({ level: "manual", prev: view }) },
      "Can't find your model? Enter the size manually",
    );

  function detectBanner(platform?: Platform) {
    detected ??= detectDevice();
    const d = detected;
    if (platform && d.platform !== platform) return null;
    const box = h("div", { class: "detect" });
    if (d.matches.length) {
      box.append(h("p", null, `Looks like you're on ${d.matches.length > 1 ? "one of these" : "a"}:`));
      const list = h("div", { class: "detect-list" });
      for (const m of d.matches.slice(0, 4)) list.append(h("button", { type: "button", class: "chip", onclick: () => choose(m) }, m.name));
      box.append(list);
    } else {
      box.append(
        h("p", null, `This ${d.label} is ${d.w} × ${d.h} px at ${d.scale}x.`),
        h("button", { type: "button", class: "chip", onclick: () => useSize(d.w, d.h, d.scale) }, "Use this screen"),
      );
    }
    return box;
  }

  function cards(items: { key: string; label: string; sub: string; icon: string; onclick: () => void }[], cls = "") {
    const grid = h("div", { class: `card-grid ${cls}` });
    for (const it of items)
      grid.append(
        h("button", { type: "button", class: "pick-card", onclick: it.onclick }, icon(it.icon), h("span", { class: "pick-label" }, it.label), h("span", { class: "pick-sub" }, it.sub)),
      );
    return grid;
  }

  function crumbs() {
    if (view.level === "platform" || view.level === "manual") return null;
    const nav = h("nav", { class: "crumbs", "aria-label": "Device category" });
    nav.append(h("button", { type: "button", onclick: () => setView({ level: "platform" }) }, "All devices"));
    const p = view.platform;
    nav.append(h("span", { "aria-hidden": "true" }, "›"));
    if (view.level === "models") {
      nav.append(h("button", { type: "button", onclick: () => setView({ level: "groups", platform: p }) }, platformLabel(p)));
      nav.append(h("span", { "aria-hidden": "true" }, "›"));
      nav.append(h("strong", null, groupsFor(p).find((g) => g.key === (view as { group: string }).group)?.label ?? ""));
    } else nav.append(h("strong", null, platformLabel(p)));
    return nav;
  }

  function renderBody() {
    body.innerHTML = "";
    if (query.trim()) {
      const results = searchDevices(query);
      if (results.length) {
        const list = h("div", { class: "device-list" });
        results.forEach((d) => list.append(deviceRow(d)));
        body.append(h("p", { class: "hint" }, `${results.length} match${results.length === 1 ? "" : "es"}`), list);
      } else body.append(h("p", { class: "empty" }, `No devices match “${query.trim()}”.`));
      body.append(cantFind());
      return;
    }
    if (view.level === "platform") {
      body.append(
        detectBanner() ?? "",
        cards(PLATFORMS.map((p) => ({ key: p.id, label: p.label, sub: p.sub, icon: p.id, onclick: () => setView({ level: "groups", platform: p.id }) })), "platforms"),
        cantFind(),
      );
    } else if (view.level === "groups") {
      const platform = view.platform;
      body.append(
        detectBanner(platform) ?? "",
        cards(groupsFor(platform).map((g) => ({ ...g, onclick: () => setView({ level: "models", platform, group: g.key }) })), platform === "android" ? "brands" : ""),
        cantFind(),
      );
    } else if (view.level === "models") {
      const g = groupsFor(view.platform).find((x) => x.key === (view as { group: string }).group);
      const devices = devicesFor(view.platform).filter((d) => g?.match(d));
      const byCat = new Map<Category, Device[]>();
      for (const d of devices) byCat.set(d.category, [...(byCat.get(d.category) ?? []), d]);
      for (const [cat, list] of byCat) {
        if (byCat.size > 1) body.append(h("h3", { class: "list-head" }, CATEGORY_LABEL[cat]));
        const el = h("div", { class: "device-list" });
        list.forEach((d) => el.append(deviceRow(d)));
        body.append(el);
      }
      body.append(cantFind());
    } else {
      body.append(manualForm());
    }
  }

  function manualForm() {
    const num = (label: string, key: "w" | "h") =>
      h(
        "label",
        { class: "field" },
        h("span", null, label),
        h("input", {
          type: "number",
          inputMode: "numeric",
          min: "64",
          max: "16384",
          value: String(manual[key]),
          oninput: (e: Event) => {
            manual[key] = Math.round(Number((e.target as HTMLInputElement).value));
            api.refreshChrome();
          },
        }),
      );
    const scaleOptions = [...new Set([...SCALES, manual.scale])].sort((a, b) => a - b);
    const scale = h(
      "select",
      {
        onchange: (e: Event) => {
          manual.scale = Number((e.target as HTMLSelectElement).value);
        },
      },
      ...scaleOptions.map((s) => h("option", { value: String(s), selected: s === manual.scale }, `${s}x${s === 1 ? " (standard)" : s === 2 ? " (Retina)" : ""}`)),
    );
    detected ??= detectDevice();
    const d = detected;
    return h(
      "form",
      {
        class: "manual",
        onsubmit: (e: Event) => {
          e.preventDefault();
          if (manualValid()) useSize(manual.w, manual.h, manual.scale);
        },
      },
      h("p", { class: "hint" }, "Enter the screen's physical resolution in pixels (not the “looks like” size). Phone specs list it as e.g. 1206 × 2622."),
      h("div", { class: "row" }, num("Width (px)", "w"), num("Height (px)", "h")),
      h("label", { class: "field" }, h("span", null, "Display scale"), scale),
      h(
        "button",
        {
          type: "button",
          class: "link",
          onclick: () => {
            Object.assign(manual, { w: d.w, h: d.h, scale: d.scale });
            renderBody();
            api.refreshChrome();
          },
        },
        `Fill in this screen (${d.w} × ${d.h} @${d.scale}x)`,
      ),
      h("button", { type: "submit", hidden: true }),
    );
  }

  function title(): [string, string] {
    switch (view.level) {
      case "platform":
        return ["Which device is it for?", "Pick your device so the wallpaper matches its screen pixel for pixel."];
      case "groups":
        return view.platform === "android" ? ["Which brand?", "Pick your phone or tablet maker."] : ["Which kind of device?", ""];
      case "models":
        return ["Which model?", "Sizes are the native screen resolution."];
      default:
        return ["Enter your screen size", ""];
    }
  }

  function render(r: HTMLElement) {
    root = r;
    root.innerHTML = "";
    const [t, sub] = title();
    root.append(h("h2", { class: "step-title" }, t));
    if (sub) root.append(h("p", { class: "step-sub" }, sub));
    if (view.level !== "manual") {
      const search = h("input", {
        type: "search",
        class: "search",
        placeholder: "Search, e.g. iPhone 17 Pro, Pixel 10, S25 Ultra",
        value: query,
        "aria-label": "Search devices",
        autocomplete: "off",
        enterKeyHint: "search",
        oninput: (e: Event) => {
          query = (e.target as HTMLInputElement).value;
          renderBody();
        },
      });
      root.append(h("div", { class: "search-wrap" }, search));
    }
    root.append(crumbs() ?? "");
    body = h("div", { class: "device-body" });
    root.append(body);
    renderBody();
  }

  return {
    render,
    back() {
      if (query) {
        query = "";
        render(root);
        return true;
      }
      if (view.level === "manual") setView(view.prev);
      else if (view.level === "models") setView({ level: "groups", platform: view.platform });
      else if (view.level === "groups") setView({ level: "platform" });
      else return false;
      return true;
    },
    canGoBack: () => view.level !== "platform" || query !== "",
    ready() {
      if (view.level === "manual") return manualValid() ? { ok: true } : { ok: false, hint: "Enter a size between 64 and 16384 px" };
      return app.state.sized ? { ok: true } : { ok: false, hint: "Pick a device to continue" };
    },
    primary: {
      label: () => (view.level === "manual" ? "Use this size" : "Next"),
      run: () => (view.level === "manual" ? manualValid() && useSize(manual.w, manual.h, manual.scale) : api.next()),
    },
  } as StepView;
}
