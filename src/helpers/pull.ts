import { reducesMotion } from "./motion.js";

/**
 * Pull to sync on a phone list: the strip that opens under the header as the
 * list is pulled down from its top, the wheel in it, and what both do once the
 * finger lifts. Mail drew it first and notes copied it; this is the one copy.
 *
 * The app keeps its own touch handling, since what else a drag on its list can
 * mean (a row swipe, a hold that selects) is the app's. It hands each move's
 * distance to `move` and the lift to `end`, and draws the strip with
 * `<PullStrip>`. Per-frame work writes styles straight to the strip.
 */

/** Pull distance (after resistance) that arms a sync on release. */
export const PULL_READY_PX = 64;
/** Maximum resisted distance for wheel rotation. */
export const PULL_MAX_PX = 100;
/** The strip's height while a sync runs. */
export const PULL_OPEN_PX = 32;
/** How long the strip takes to close: the time a phone sheet takes to leave. */
export const PULL_CLOSE_MS = 180;
/** One turn of the wheel while a sync runs. */
export const PULL_SPIN_MS = 1000;
/**
 * The least the wheel turns after a release, however fast the sync. Below one
 * turn on purpose, like the desktop sync buttons' floor, so the finish closes
 * out one clean rotation.
 */
export const PULL_MIN_SPIN_MS = 400;
/** The wheel's turn while the finger pulls, in degrees for each px of strip. */
export const PULL_DEG_PER_PX = 4;

/** Half-speed resistance for the strip, capped. */
export function pullDistance(dy: number): number {
  return Math.max(0, Math.min(PULL_MAX_PX, dy * 0.5));
}

// Keep the gesture threshold independent of how much room the strip takes.
function stripHeight(distance: number): number {
  if (distance <= 40) return distance;
  if (distance <= PULL_READY_PX) return 40 + (distance - 40) / 3;
  return 48 + (distance - PULL_READY_PX) * 2 / 9;
}

/** Where the wheel comes to rest: the next full turn at or past its angle, so it never turns back. */
export function spinRestAngle(angle: number): number {
  return Math.ceil(angle / 360) * 360;
}

/**
 * How the wheel finishes once the sync ends, `elapsedMs` into its spin from
 * `fromDeg`: it keeps the spin's own speed, turns for at least
 * PULL_MIN_SPIN_MS in all, and stops on the next upright angle. A finish of
 * fixed length squeezed up to a whole turn into a fraction of a second, which
 * a fast sync showed as a burst of glitchy spinning.
 */
export function spinFinish(fromDeg: number, elapsedMs: number): { nowDeg: number; restDeg: number; durationMs: number } {
  const degPerMs = 360 / PULL_SPIN_MS;
  const elapsed = Math.max(0, elapsedMs);
  const nowDeg = fromDeg + elapsed * degPerMs;
  const restDeg = spinRestAngle(fromDeg + Math.max(elapsed, PULL_MIN_SPIN_MS) * degPerMs);
  return { nowDeg, restDeg, durationMs: (restDeg - nowDeg) / degPerMs };
}

export interface PullToSyncOptions {
  /** Runs the sync. The wheel turns until it settles, failed or not. */
  onPull: () => Promise<unknown>;
  /** Shown only when onPull explicitly resolves true. */
  successLabel?: string;
  /** The pull crossed the line that arms a sync: a light haptic. */
  onReady?: () => void;
  /** The finger lifted past the line and the sync starts: a firmer haptic. */
  onCommit?: () => void;
  /** The sync ended and the wheel is upright: a tick. */
  onDone?: () => void;
  /** The strip's words while pulled short of the line. "Pull to sync" by default. */
  pullLabel?: () => string;
}

export interface PullToSync {
  /** The finger is `dy` px below where the pull began. */
  move(dy: number): void;
  /** The finger lifted. `commit` false (a touchcancel) closes the strip without a sync. */
  end(commit: boolean): void;
  /** A sync started from the strip is still running or its strip still closing. */
  syncing(): boolean;
  /** Stops the wheel, for the app's effect cleanup. */
  destroy(): void;
}

const READY_LABEL = "Release to sync";
const SYNCING_LABEL = "Syncing";
const DEFAULT_LABEL = "Pull to sync";

/**
 * Runs the strip `strip()` returns. `options()` is read on every event, so an
 * app can pass a ref's current handlers.
 */
export function createPullToSync(strip: () => HTMLElement | null, options: () => PullToSyncOptions): PullToSync {
  let syncing = false;
  let pulledAngle = 0;
  let destroyed = false;
  let timer: number | undefined;
  let wheel: Animation | null = null;

  const label = (el: HTMLElement, text: string) => {
    const span = el.querySelector<HTMLElement>("[data-pull-label]");
    if (span) span.textContent = text;
  };
  const icon = (el: HTMLElement) => el.querySelector<HTMLElement>("[data-pull-icon]");
  const restLabel = () => options().pullLabel?.() ?? DEFAULT_LABEL;

  // The strip closes with its words and its wheel as they stand, and both go
  // back to rest once it is shut, where nobody sees them change.
  const close = (el: HTMLElement, done?: () => void) => {
    el.dataset.animate = "true";
    el.dataset.ready = "false";
    el.style.height = "0px";
    timer = window.setTimeout(() => {
      // A new pull that began meanwhile has its own words and angle. The
      // app's words are asked for again on the next pull, never here.
      if (el.style.height === "0px") {
        delete el.dataset.success;
        label(el, DEFAULT_LABEL);
        const i = icon(el);
        if (i) i.style.transform = "";
      }
      done?.();
    }, PULL_CLOSE_MS);
  };

  return {
    move(dy) {
      const el = strip();
      if (!el || syncing) return;
      window.clearTimeout(timer);
      el.dataset.animate = "false";
      const d = pullDistance(dy);
      const ready = d >= PULL_READY_PX;
      if (ready && el.dataset.ready !== "true") options().onReady?.();
      el.style.height = `${stripHeight(d)}px`;
      el.dataset.ready = ready ? "true" : "false";
      label(el, ready ? READY_LABEL : restLabel());
      pulledAngle = d * PULL_DEG_PER_PX;
      const i = icon(el);
      const sheet = i?.querySelector<SVGGElement>("[data-pull-sheet]");
      if (sheet) sheet.style.transform = `translateY(${5 * Math.max(0, 1 - d / PULL_READY_PX)}px)`;
      else if (i) i.style.transform = `rotate(${pulledAngle}deg)`;
    },
    end(commit) {
      const el = strip();
      if (!el || syncing) return;
      if (el.dataset.ready !== "true" || !commit) return close(el);
      syncing = true;
      const o = options();
      o.onCommit?.();
      el.dataset.animate = "true";
      el.dataset.ready = "false";
      el.style.height = `${PULL_OPEN_PX}px`;
      label(el, SYNCING_LABEL);
      // The wheel turns on from the angle the pull left it at, so nothing
      // jumps as the finger lifts.
      const i = icon(el);
      const sheet = i?.querySelector<SVGGElement>("[data-pull-sheet]");
      const target = sheet ?? i;
      const from = sheet ? 0 : pulledAngle;
      const moving = target && typeof target.animate === "function" && !reducesMotion();
      const spin = (wheel = moving ? target.animate(
        sheet
          ? [{ transform: "translateY(0)" }, { transform: "translateY(4px)" }, { transform: "translateY(0)" }]
          : [{ transform: `rotate(${from}deg)` }, { transform: `rotate(${from + 360}deg)` }],
        { duration: PULL_SPIN_MS, iterations: Infinity, easing: sheet ? "ease-in-out" : "linear" },
      ) : null);
      const finish = (success: boolean) => {
        if (destroyed) return;
        wheel = null;
        if (i) i.style.transform = "";
        options().onDone?.();
        const hide = () => close(el, () => { syncing = false; });
        if (!success || !o.successLabel) return hide();
        el.dataset.success = "true";
        label(el, o.successLabel);
        timer = window.setTimeout(hide, 500);
      };
      void o.onPull()
        .catch(() => false)
        .then((result) => {
          if (destroyed) return;
          const done = () => finish(result === true);
          if (!i || !spin || wheel !== spin) return done();
          if (sheet) {
            const elapsed = Number(spin.currentTime ?? 0);
            const end = Math.ceil(Math.max(elapsed, PULL_MIN_SPIN_MS) / PULL_SPIN_MS) * PULL_SPIN_MS;
            timer = window.setTimeout(() => { spin.cancel(); done(); }, end - elapsed);
            return;
          }
          // The wheel keeps its speed to its next upright turn, after a floor.
          const { nowDeg, restDeg, durationMs } = spinFinish(from, Number(spin.currentTime ?? 0));
          spin.cancel();
          const rest = (wheel = i.animate([{ transform: `rotate(${nowDeg}deg)` }, { transform: `rotate(${restDeg}deg)` }], {
            duration: durationMs,
            easing: "linear",
            fill: "forwards",
          }));
          rest.onfinish = () => {
            rest.cancel();
            done();
          };
        });
    },
    syncing: () => syncing,
    destroy() {
      destroyed = true;
      window.clearTimeout(timer);
      wheel?.cancel();
      wheel = null;
    },
  };
}
