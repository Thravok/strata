import { encodeHash, decodeHash, defaultSettings, DEVICE_STEP, LAST_STEP, STEPS } from "../state";
import { $, debounce, h } from "./dom";
import { renderPreview } from "./preview";
import { app, onCommit } from "./store";
import { createColorsStep } from "./steps/colors";
import { createDeviceStep } from "./steps/device";
import { createDownloadStep } from "./steps/download";
import { createPatternStep } from "./steps/pattern";
import { createTuneStep } from "./steps/tune";
import type { StepView, WizardApi } from "./steps/types";

export function startWizard() {
  const stepEl = $<HTMLDivElement>("step");
  const stepper = $<HTMLOListElement>("stepper");
  const back = $<HTMLButtonElement>("back");
  const next = $<HTMLButtonElement>("next");
  const hint = $<HTMLSpanElement>("actionHint");

  let views: StepView[] = [];
  let current: StepView | undefined;

  const api: WizardApi = {
    go,
    next: () => go(app.state.step + 1),
    refreshChrome,
  };

  const makeViews = () => [createPatternStep(), createColorsStep(), createDeviceStep(api), createTuneStep(), createDownloadStep(api)];
  views = makeViews();

  const writeHash = debounce(() => history.replaceState(null, "", encodeHash(app.state)), 250);

  function go(step: number) {
    step = Math.max(0, Math.min(LAST_STEP, step));
    if (step > DEVICE_STEP && !app.state.sized) step = DEVICE_STEP;
    current?.leave?.();
    app.state.step = step;
    current = views[step];
    document.body.dataset.step = String(step);
    current.render(stepEl);
    stepEl.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
    document.querySelector(".step-pane")?.scrollTo({ top: 0 });
    refreshChrome();
    renderPreview();
    writeHash();
  }

  function refreshChrome() {
    const s = app.state;
    stepper.innerHTML = "";
    STEPS.forEach((label, i) => {
      const reachable = i <= DEVICE_STEP || s.sized;
      stepper.append(
        h(
          "li",
          { class: i === s.step ? "current" : i < s.step ? "done" : "" },
          h(
            "button",
            { type: "button", disabled: !reachable, "aria-current": i === s.step ? "step" : undefined, onclick: () => go(i) },
            h("span", { class: "num" }, String(i + 1)),
            h("span", { class: "label" }, label),
          ),
        ),
      );
    });
    const view = current!;
    const { ok, hint: why } = view.ready();
    back.hidden = s.step === 0 && !view.canGoBack?.();
    next.textContent = view.primary?.label() ?? (s.step < LAST_STEP ? `Next: ${STEPS[s.step + 1]}` : "Done");
    next.disabled = !ok;
    hint.textContent = ok ? `Step ${s.step + 1} of ${STEPS.length}` : (why ?? "");
  }

  back.addEventListener("click", () => {
    if (current?.back?.()) return;
    go(app.state.step - 1);
  });
  next.addEventListener("click", () => {
    if (current?.primary) current.primary.run();
    else go(app.state.step + 1);
  });

  onCommit((o) => {
    if (o.step) current?.render(stepEl);
    refreshChrome();
    if (o.preview !== false) renderPreview();
    writeHash();
  });

  const resize = debounce(renderPreview, 120);
  new ResizeObserver(resize).observe($("frameStage"));
  matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener("change", () => renderPreview());

  window.addEventListener("hashchange", () => {
    if (location.hash === encodeHash(app.state)) return;
    app.state = decodeHash(location.hash, defaultSettings());
    views = makeViews();
    current = undefined;
    go(app.state.step);
  });

  go(app.state.step);
}
