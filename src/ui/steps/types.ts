export interface StepView {
  render(root: HTMLElement): void;
  /** Handles Back inside the step (e.g. going up a level); return false to leave the step. */
  back?(): boolean;
  /** Whether Back has something to do inside the step (keeps it visible on the first step). */
  canGoBack?(): boolean;
  /** Whether "Next" is allowed, plus a hint shown when it isn't. */
  ready(): { ok: boolean; hint?: string };
  /** Replaces the default "Next" action (the Download step uses it for the PNG button). */
  primary?: { label(): string; run(): void };
  leave?(): void;
}

export interface WizardApi {
  go(step: number): void;
  next(): void;
  /** Re-sync the action bar after the step changed its own sub-state. */
  refreshChrome(): void;
}
