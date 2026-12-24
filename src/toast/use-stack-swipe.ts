"use client";

/**
 * Swiping the toast stack out of the bottom bar's nav pill, and back into it
 * (ported from the CS practice room redesign).
 *
 * A finger that lands on the pill, or in the gaps level with it, and pulls up
 * fans the stack out. With the stack out, a finger pulling down from the same
 * place tucks it back. The tap band still does both with a tap.
 *
 * The stack follows the finger, both ways, and only the release decides
 * (0.25): past half the travel, or a flick along the swipe, and the stack
 * goes the rest of the way; short of it, or a flick back, and it goes back
 * to where it was. The arithmetic is `stack-swipe.ts`.
 *
 * The tap on a tab is the thing protected here. Nothing is decided on the way
 * down: no `preventDefault`, no timer, no pointer capture. A press only
 * becomes a swipe once it has travelled the slop in `stack-swipe.ts`,
 * which a tap never does, so the click that switches tabs reaches the tab
 * exactly as it did before this existed. Capture is taken at the claim and
 * only for a mouse. A touch is already captured by the element it started on,
 * which is what keeps the moves arriving after the finger leaves the pill, and
 * taking capture on the way down would retarget the release and swallow the
 * tap.
 *
 * The pill is painted, never re-rendered. The pull's progress, the finger's
 * place along the pill and the lift are custom properties written on the pill
 * itself and on Sonner's list, and so is `--fan`, where the stack stands
 * between tucked (0) and fanned (1), which toast.css draws the cards from. On
 * the root they would be inherited by every element on the page and restyle
 * it each frame. Once the finger lifts the list carries `data-swipe-settle`
 * for the 400ms the stack takes to get where the release sent it.
 *
 * What the app's bottom bar owes this hook: the pill carries `data-dl-pill`
 * (or the app passes its own selector as `pill`), spreads the returned
 * handlers, and sets `touch-action: none`. What the hook writes on the pill
 * for the app's own stylesheet to draw: `data-pull="on"` while a finger pulls
 * and `data-pull="swell"` for 460ms once a release sends the stack, with
 * `--pull` (0 to 1, how far along the travel), `--pull-x` (the finger's place
 * along the pill) and `--pull-lift` (px).
 *
 * Three things an app may add (StackSwipeHost). `liftTarget` names a second
 * element that gets `--pull-lift` too, for a piece beside the pill that rises
 * with it. `onFan` and `onTuck` are the two ticks apart, for an app whose
 * haptics differ by direction. And `pullOn` says when the matched pill draws
 * the pull at all: where another bar can stand in the pill's place and draws
 * none, the hook writes nothing and the peeking cards stay down with it.
 *
 * @see `stack-swipe.ts`, what a drag means
 * @see `toast-band.tsx`, the gaps beside the pill
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  SWIPE_CLICK_GUARD_MS,
  claimSwipe,
  inSwipeBand,
  readSwipe,
  swipeCommits,
  type SwipeRead,
  type SwipeStart,
} from "./stack-swipe.js";
import { sheetReleaseVelocity, type SheetSample } from "../components/sheet-release.js";
import { useToastPillPresence } from "./toast-dock.js";
import {
  readToastCount,
  readToastsExpanded,
  setToastsExpanded,
} from "./toast-stack.js";
import { reducesMotion } from "../helpers/motion.js";

/** The nav pill, when the app does not name its own. */
export const DEFAULT_PILL_SELECTOR = "[data-dl-pill]";
const TOASTER_SELECTOR = '[data-sonner-toaster][data-y-position="bottom"]';

/** How long the lens swells and fades once the stack moves. Matches the CSS. */
const SWELL_MS = 460;

/** How long the stack takes to go where a release sent it: Sonner's 400ms. */
const SETTLE_MS = 400;

/** The most moves a press keeps for reading its speed at the release. */
const SAMPLES_KEPT = 6;

/** A press in flight, from the moment it lands. */
type Press = SwipeStart & {
  id: number;
  pointerType: string;
  pill: HTMLElement;
  pillLeft: number;
  /** Whether this pill draws the pull (`pullOn`). False: nothing is painted. */
  draws: boolean;
  /** The app's second element for `--pull-lift` (`liftTarget`), if it is on the page. */
  also: HTMLElement | null;
  direction: -1 | 0 | 1;
  /** How far along the travel the finger is, 0 to 1, once claimed. */
  progress: number;
  /** Where the finger was and when, oldest first, for the release's speed. */
  samples: SheetSample[];
  /** The finger has lifted, or the press was cancelled. */
  done: boolean;
};

/** What differs from app to app, shared by the pill's swipe and the band. */
export type StackSwipeHost = {
  /** A selector for the bottom bar's nav pill. Defaults to `[data-dl-pill]`. */
  pill?: string;
  /**
   * Called once each time a finger fans the stack out or tucks it, as the
   * release sends it, for the app's own haptic tick. A release that sends
   * the stack back plays nothing. Nothing is played when it is left out.
   */
  onTick?: () => void;
  /**
   * The tick for the stack fanning out alone, in place of `onTick`. For an
   * app whose haptics differ by direction: something arriving, something
   * leaving.
   */
  onFan?: () => void;
  /** The tick for the stack tucking away alone, in place of `onTick`. */
  onTuck?: () => void;
  /**
   * A selector for a second element that gets `--pull-lift` as the pill
   * does, and loses it with the pill: a piece of the bar beside the pill that
   * should rise with it under a pull.
   */
  liftTarget?: string;
  /**
   * A selector the matched pill must also match to draw the pull. For a bar
   * whose middle piece is not always the pill (a selection bar that swaps in
   * and draws no lens): while the piece does not match, the swipe still fans
   * and tucks the stack, but nothing is written on the piece and the peeking
   * cards do not lift, since there is no lift for them to follow. Left out,
   * the pill always draws.
   */
  pullOn?: string;
  /**
   * Whether motion is reduced right now. Left out, it is the kit's one
   * answer (helpers/motion.ts): the app's reader if it named one with
   * `setMotionReader`, else the switch the `<Toaster>` was handed as
   * selectors, else the system's setting. So an app that has told the
   * `<Toaster>` about its switch passes nothing here.
   */
  reducedMotion?: () => boolean;
};

export type StackSwipeOptions = StackSwipeHost & {
  /**
   * Where the handlers are spread. The pill takes a press anywhere on it; the
   * band only one level with the pill, since the strip under it runs into the
   * system's home gesture.
   */
  zone: "pill" | "band";
};

export type StackSwipe = {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  /**
   * Swallows a click that arrives just after a claimed swipe, before the next
   * press. Browsers send none for a touch that travelled; this is the
   * backstop, spread as `onClickCapture` so it runs before the tab's own
   * handler does.
   */
  onClickCapture: (event: ReactMouseEvent<HTMLElement>) => void;
};

function toaster(): HTMLElement | null {
  return document.querySelector<HTMLElement>(TOASTER_SELECTOR);
}

/** What a pull writes on, fixed for the length of a press. */
type Painted = Pick<Press, "pill" | "draws" | "also">;

/** The timer that takes `data-swipe-settle` off the list again. */
let settleTimer: ReturnType<typeof setTimeout> | undefined;

function clearSettle() {
  if (settleTimer !== undefined) clearTimeout(settleTimer);
  settleTimer = undefined;
  toaster()?.removeAttribute("data-swipe-settle");
}

/**
 * Hands the pill and the cards to the finger: no transitions. The cards
 * start where they stand, so a claim moves nothing.
 */
function begin(press: Painted, open: boolean) {
  if (!press.draws) return;
  clearSettle();
  press.pill.dataset.pull = "on";
  const list = toaster();
  list?.setAttribute("data-pulling", "");
  list?.style.setProperty("--fan", open ? "1" : "0");
}

function paint(press: Press, read: SwipeRead, x: number) {
  // A pill that draws no pull does not lift, so the cards behind it don't
  // either: they would rise from behind a bar that stayed where it was.
  if (!press.draws) return;
  const along = Math.min(Math.max(x - press.pillLeft, 0), press.pill.offsetWidth);
  const style = press.pill.style;
  const px = `${read.lift.toFixed(2)}px`;
  style.setProperty("--pull", read.progress.toFixed(3));
  style.setProperty("--pull-x", `${Math.round(along)}px`);
  style.setProperty("--pull-lift", px);
  press.also?.style.setProperty("--pull-lift", px);
  const list = toaster();
  list?.style.setProperty("--pull-lift", px);
  list?.style.setProperty("--fan", read.fan.toFixed(3));
}

/** Lets the pill and the cards ease back to rest. */
function release(press: Painted) {
  if (!press.draws) return;
  const { pill } = press;
  if (pill.dataset.pull === "on") delete pill.dataset.pull;
  pill.style.removeProperty("--pull");
  pill.style.removeProperty("--pull-lift");
  press.also?.style.removeProperty("--pull-lift");
  const list = toaster();
  list?.removeAttribute("data-pulling");
  list?.style.removeProperty("--pull-lift");
  list?.style.removeProperty("--fan");
}

/**
 * The finger lifted: the cards go the rest of the way, to where the release
 * sent them or back, on the curve for a motion already under way. Under
 * reduced motion toast.css stops every toast transition, so they land.
 */
function settleFrom(press: Painted) {
  if (!press.draws) return;
  const list = toaster();
  if (!list) return;
  clearSettle();
  list.setAttribute("data-swipe-settle", "");
  settleTimer = setTimeout(clearSettle, SETTLE_MS);
}

/**
 * A release sent the stack: the lens swells out and the pill drops back while
 * the cards travel. Under reduced motion the light simply goes, since the
 * stylesheet already cuts the swell to nothing.
 */
function swell(press: Painted, reduced: boolean) {
  release(press);
  if (reduced || !press.draws) return;
  const { pill } = press;
  pill.dataset.pull = "swell";
  window.setTimeout(() => {
    if (pill.dataset.pull === "swell") delete pill.dataset.pull;
  }, SWELL_MS);
}

/**
 * The app's tick for the stack moving: its own tick for that direction when
 * it has one, else the one tick for both.
 */
export function stackTick(host: StackSwipeHost, open: boolean): void {
  (open ? (host.onFan ?? host.onTick) : (host.onTuck ?? host.onTick))?.();
}

/**
 * Claims the press once it has travelled far enough to mean something, and
 * hands the pill to the finger. False while it is still a possible tap.
 */
function claim(current: Press, event: ReactPointerEvent<HTMLElement>): boolean {
  const direction = claimSwipe(current, event.clientX, event.clientY);
  if (direction === 0) return false;
  current.direction = direction;
  if (current.pointerType === "mouse") {
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* the pointer is already gone */
    }
  }
  begin(current, current.open);
  return true;
}

/** Keeps where the finger was and when, for the release's speed. */
function sample(current: Press, y: number) {
  const last = current.samples[current.samples.length - 1];
  // A move that did not move is left out, as sheetReleaseVelocity expects.
  if (last && last.y === y) return;
  current.samples.push({ y, t: performance.now() });
  if (current.samples.length > SAMPLES_KEPT) current.samples.shift();
}

/** Follows a claimed press to the pointer's current position. */
function follow(current: Press, x: number, y: number) {
  sample(current, y);
  const read = readSwipe(current, current.direction as -1 | 1, y);
  current.progress = read.progress;
  paint(current, read, x);
}

/**
 * The finger lifted, or the press was cancelled: the release decides. Past
 * half the travel, or a flick along the swipe, the stack goes: buzz, swell
 * the lens, and fan or tuck. Otherwise it goes back with no buzz, since
 * nothing moved. With nothing stacked nothing goes either, so nothing buzzes.
 * A cancelled press (the system took the touch) never sends the stack.
 */
function decide(current: Press, released: boolean, host: StackSwipeHost) {
  current.done = true;
  const velocity = released ? sheetReleaseVelocity(current.samples, performance.now()) : 0;
  const direction = current.direction as -1 | 1;
  const goes = released && readToastCount() > 0 && swipeCommits(direction, current.progress, velocity);
  settleFrom(current);
  if (!goes) {
    release(current);
    return;
  }
  const open = direction === 1;
  stackTick(host, open);
  swell(current, (host.reducedMotion ?? reducesMotion)());
  setToastsExpanded(open);
}

/** Reads a drag on the pill or the gaps beside it as the toast stack's swipe. */
export function useStackSwipe({
  zone,
  pill,
  onTick,
  onFan,
  onTuck,
  liftTarget,
  pullOn,
  reducedMotion,
}: StackSwipeOptions): StackSwipe {
  // The pill's swipe is mounted with the bar, so it says a pill is on the
  // page: the `<Toaster>` docks phone toasts only while one is.
  useToastPillPresence(zone === "pill");
  const press = useRef<Press | null>(null);
  const guardUntil = useRef(0);
  // The app's side, read at the moment a press needs it, so a new callback
  // identity never rebuilds the handlers.
  const host = useRef<StackSwipeHost>({ pill, onTick, onFan, onTuck, liftTarget, pullOn, reducedMotion });
  useEffect(() => {
    host.current = { pill, onTick, onFan, onTuck, liftTarget, pullOn, reducedMotion };
  }, [pill, onTick, onFan, onTuck, liftTarget, pullOn, reducedMotion]);

  // Cleared on unmount, so a bar that leaves mid-pull (a page opened from a
  // toast's action) doesn't leave Sonner's list with its transitions off.
  useEffect(
    () => () => {
      const current = press.current;
      if (current && current.direction !== 0 && !current.done) release(current);
    },
    [],
  );

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      // A new press owns whatever click comes after it, so the guard left by
      // the last swipe never eats a tap that follows it quickly.
      guardUntil.current = 0;
      press.current = null;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const pill = document.querySelector<HTMLElement>(host.current.pill ?? DEFAULT_PILL_SELECTOR);
      if (!pill) return;
      const box = pill.getBoundingClientRect();
      if (zone === "band" && !inSwipeBand(event.clientY, box.top, box.bottom)) return;
      press.current = {
        id: event.pointerId,
        pointerType: event.pointerType,
        x: event.clientX,
        y: event.clientY,
        pillTop: box.top,
        open: readToastsExpanded(),
        pill,
        pillLeft: box.left,
        draws: host.current.pullOn === undefined || pill.matches(host.current.pullOn),
        also: host.current.liftTarget ? document.querySelector<HTMLElement>(host.current.liftTarget) : null,
        pillHeight: box.bottom - box.top,
        direction: 0,
        progress: 0,
        samples: [{ y: event.clientY, t: performance.now() }],
        done: false,
      };
    },
    [zone],
  );

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const current = press.current;
    if (!current || current.done || event.pointerId !== current.id) return;
    if (current.direction === 0 && !claim(current, event)) return;
    follow(current, event.clientX, event.clientY);
  }, []);

  const end = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const current = press.current;
    if (!current || event.pointerId !== current.id) return;
    press.current = null;
    if (current.direction === 0) return;
    guardUntil.current = performance.now() + SWIPE_CLICK_GUARD_MS;
    if (current.done) return;
    const released = event.type === "pointerup";
    // The lift's own place counts: a finger can move in the last instant.
    if (released) follow(current, event.clientX, event.clientY);
    decide(current, released, host.current);
  }, []);

  const onClickCapture = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    if (performance.now() >= guardUntil.current) return;
    guardUntil.current = 0;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  // One object for the life of the caller, so spreading it is not a new set
  // of handlers on every render.
  return useMemo(
    () => ({
      onPointerDown,
      onPointerMove,
      onPointerUp: end,
      onPointerCancel: end,
      onClickCapture,
    }),
    [end, onClickCapture, onPointerDown, onPointerMove],
  );
}
