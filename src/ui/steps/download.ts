import { isIOS } from "../../devices";
import { getPattern } from "../../patterns";
import { DEVICE_STEP, encodeHash, STEPS } from "../../state";
import { getTheme } from "../../themes";
import { h } from "../dom";
import { download, exportFile, fileName } from "../preview";
import { app, currentCategory, currentDevice, currentJob, deviceLabel } from "../store";
import type { StepView, WizardApi } from "./types";

/** Mobile Safari refuses canvases above 16,777,216 pixels. */
const IOS_CANVAS_LIMIT = 16_777_216;

let cache: { key: string; png: Promise<{ blob: Blob; ms: number }> } | undefined;

/** Renders the PNG once per unique job, so Download and Save to Photos share the work. */
function pngFor() {
  const job = currentJob();
  const key = JSON.stringify(job);
  if (cache?.key !== key) {
    const png = exportFile("png", job);
    png.catch(() => (cache = undefined));
    cache = { key, png };
  }
  return cache.png;
}

function howTo(): string[] {
  const d = currentDevice();
  const cat = currentCategory();
  const platform = d?.platform ?? (cat === "phone" || cat === "tablet" ? (isIOS() ? "apple" : "android") : "other");
  if (platform === "apple" && (cat === "phone" || cat === "tablet")) {
    return [
      "Tap Save to Photos (or download, then open the file and tap Share → Save Image).",
      "Open Photos, tap the image, then Share → Use as Wallpaper.",
      "If iOS zooms in, pinch out until the edges line up, then tap Add.",
    ];
  }
  if (platform === "android") {
    return [
      "Tap Save to Photos or Download PNG.",
      "Open the image in Photos or Gallery, tap ⋮ → Set as wallpaper.",
      "Choose Home screen, Lock screen or both.",
    ];
  }
  if (platform === "apple") {
    return [
      "Click Download PNG.",
      "In Finder, right-click the file → Set Desktop Picture.",
      "Or open System Settings → Wallpaper → Add Photo.",
    ];
  }
  if (cat === "handheld") return ["Download the PNG and copy it to the device.", "Set it from the device's personalization or background settings."];
  return [
    "Click Download PNG.",
    "Windows: right-click the file → Set as desktop background.",
    "Linux: open Settings → Background (or Appearance) and choose the file.",
  ];
}

export function createDownloadStep(api: WizardApi): StepView {
  let root: HTMLElement;
  let busy = false;
  let pngBtn: HTMLButtonElement;
  let note: HTMLElement;

  const canShareFiles = () => {
    try {
      return !!navigator.canShare?.({ files: [new File([new Blob()], "x.png", { type: "image/png" })] });
    } catch {
      return false;
    }
  };

  async function savePng() {
    if (busy) return;
    busy = true;
    pngBtn.disabled = true;
    pngBtn.textContent = "Rendering…";
    try {
      const { blob, ms } = await pngFor();
      download(blob, fileName("png"));
      note.textContent = `Saved ${app.state.width}×${app.state.height} PNG (${(blob.size / 1e6).toFixed(1)} MB, rendered in ${(ms / 1000).toFixed(1)} s).`;
    } catch (e) {
      note.textContent = `Export failed: ${e instanceof Error ? e.message : e}`;
    } finally {
      busy = false;
      pngBtn.disabled = false;
      pngBtn.textContent = "Download PNG";
    }
  }

  function render(r: HTMLElement) {
    root = r;
    root.innerHTML = "";
    const s = app.state;
    const pattern = getPattern(s.pattern);
    const theme = getTheme(s.theme);
    const custom = Object.keys(s.overrides[pattern.id] ?? {}).length > 0;
    const mp = (s.width * s.height) / 1e6;

    root.append(
      h("h2", { class: "step-title" }, "Your wallpaper is ready"),
      h(
        "dl",
        { class: "summary" },
        h("dt", null, "Device"),
        h("dd", null, deviceLabel(), currentDevice()?.estimated && h("span", { class: "badge approx" }, "approx.")),
        h("dt", null, "Size"),
        h("dd", null, `${s.width} × ${s.height} px · @${s.scale}x · ${mp.toFixed(1)} MP`),
        h("dt", null, "Pattern"),
        h("dd", null, `${pattern.name} · ${theme.name}${custom ? " (customized)" : ""}`),
        h("dt", null, "Seed"),
        h("dd", null, s.seed),
      ),
    );

    if (isIOS() && s.width * s.height > IOS_CANVAS_LIMIT) {
      root.append(
        h(
          "p",
          { class: "warn" },
          `This is ${mp.toFixed(1)} MP, above the 16.7 MP limit Safari allows on iPhone and iPad, so the PNG may fail here. Open this link on a computer to export it, or use SVG.`,
        ),
      );
    }

    pngBtn = h("button", { type: "button", class: "primary big", onclick: savePng }, "Download PNG");
    const actions = h("div", { class: "download-actions" }, pngBtn);

    if (canShareFiles()) {
      const share = h("button", { type: "button", class: "secondary big", disabled: true }, "Preparing…");
      let file: File | undefined;
      void pngFor().then(
        ({ blob }) => {
          file = new File([blob], fileName("png"), { type: "image/png" });
          share.disabled = false;
          share.textContent = "Save to Photos";
        },
        () => (share.textContent = "Share unavailable"),
      );
      share.addEventListener("click", async () => {
        if (!file) return;
        try {
          await navigator.share({ files: [file], title: "Strata wallpaper" });
        } catch (e) {
          if ((e as Error).name !== "AbortError") note.textContent = "Sharing failed; use Download PNG instead.";
        }
      });
      actions.append(share);
    } else {
      void pngFor().catch(() => undefined);
    }

    const svg = h(
      "button",
      {
        type: "button",
        class: "secondary",
        disabled: pattern.kind === "raster",
        title: pattern.kind === "raster" ? `${pattern.name} is computed per pixel; use PNG` : "Resolution-independent vector file",
        onclick: async () => {
          svg.disabled = true;
          svg.textContent = "Rendering…";
          try {
            const { blob } = await exportFile("svg");
            download(blob, fileName("svg"));
          } catch (e) {
            note.textContent = `SVG export failed: ${e instanceof Error ? e.message : e}`;
          }
          svg.disabled = false;
          svg.textContent = "SVG";
        },
      },
      "SVG",
    );
    const link = h(
      "button",
      {
        type: "button",
        class: "secondary",
        onclick: async () => {
          const url = location.origin + location.pathname + encodeHash(s);
          try {
            if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ url, title: "Strata wallpaper" });
            else {
              await navigator.clipboard.writeText(url);
              link.textContent = "Link copied";
              setTimeout(() => (link.textContent = "Copy link"), 1600);
            }
          } catch {
            /* user cancelled */
          }
        },
      },
      "Copy link",
    );
    actions.append(h("div", { class: "row-actions" }, svg, link));
    note = h("p", { class: "hint", "aria-live": "polite" });
    root.append(actions, note);

    root.append(
      h("h3", { class: "list-head" }, "Set it as your wallpaper"),
      h("ol", { class: "howto" }, ...howTo().map((t) => h("li", null, t))),
      h(
        "div",
        { class: "row-actions" },
        h("button", { type: "button", class: "link", onclick: () => api.go(STEPS.indexOf("Pattern")) }, "Try another pattern"),
        h("button", { type: "button", class: "link", onclick: () => api.go(DEVICE_STEP) }, "Change device"),
      ),
    );
  }

  return {
    render,
    ready: () => ({ ok: true }),
    primary: { label: () => "Download PNG", run: () => void savePng() },
  };
}
