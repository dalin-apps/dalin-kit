/**
 * @file The arithmetic behind swiping the toast stack out of the tab bar.
 *
 * A finger that lands on the nav pill and pulls up fans the toast stack out.
 * With the stack out, the same finger pulling down tucks it back. Everything
 * a drag can mean is decided here, pure, so the table in
 * `stack-swipe.test.ts` pins it and the hook that runs it
 * (`use-stack-swipe.ts`) only reads pointers and paints.
 *
 * The one rule this file exists to keep: a tap on a tab navigates exactly as
 * fast as it did before the gesture existed. So nothing is decided on the way
 * down and nothing waits. A press is read only once it has travelled
 * {@link SWIPE_SLOP_PX} along the axis that can mean something, which a tap
 * never does, and a browser sends no click for a touch that has.
 *
 * Ported from the CS practice room redesign, where the decisions are on the
 * dalin plans page "Swipe up on the tab bar to open the toast stack". The
 * numbers are that app's, unchanged: the two pills share a construction.
 *
 * Since 0.25 (PH-11 from notes' details pass) nothing is decided while the
 * finger is down. The stack follows the finger both ways, and the release
 * decides: past half the travel, or flicked faster than half a pixel a
 * millisecond, it goes; otherwise it goes back. Until then the stack fanned
 * the moment the finger crossed a line above the pill and could not be taken
 * back.
 */
import { SHEET_FLING_VELOCITY } from "../components/sheet-release.js";

/** How far a press travels before it stops being a tap and is claimed. */
export const SWIPE_SLOP_PX = 10;

/** The most the pill lifts under an upward pull. */
export const SWIPE_LIFT_MAX_PX = 6;

/** How much of the travel past the slop the lift follows. */
const SWIPE_LIFT_RATE = 0.25;

/**
 * How far along the travel a release has to be for the stack to go the rest
 * of the way: past half of it. Short of that it goes back.
 */
export const SWIPE_COMMIT = 0.5;

/**
 * A release faster than this, in px per ms, decides by its direction alone:
 * along the swipe it goes, against it it goes back. The family's flick
 * speed, the sheet's (sheet-release.ts).
 */
export const SWIPE_FLING_VELOCITY = SHEET_FLING_VELOCITY;

/**
 * How much more a drag has to travel along the vertical than across it to be
 * claimed. A finger sliding along the tabs is never a swipe.
 */
const SWIPE_AXIS_RATIO = 1.5;

/**
 * How long a claimed swipe swallows the click that may follow it. Browsers
 * send none for a touch that travelled; this is the backstop.
 */
export const SWIPE_CLICK_GUARD_MS = 400;

/** Where a press began, in viewport pixels, and what it could become. */
export type SwipeStart = {
  x: number;
  y: number;
  /** The pill's top edge as measured on the way down. */
  pillTop: number;
  /** The pill's height as measured on the way down: the swipe's travel. */
  pillHeight: number;
  /** Whether the stack was already fanned out when the press began. */
  open: boolean;
};

/**
 * What the press is claimed as: 1 up to open, -1 down to tuck, 0 not yet.
 *
 * Only the direction that can do something is claimed: up while the stack is
 * tucked, down while it is out. The other direction stays nobody's, which on
 * a pill with `touch-action: none` means it does nothing at all.
 */
export function claimSwipe(start: SwipeStart, x: number, y: number): -1 | 0 | 1 {
  const up = start.y - y;
  const across = Math.abs(x - start.x);
  if (!start.open && up >= SWIPE_SLOP_PX && up > across * SWIPE_AXIS_RATIO) return 1;
  const down = -up;
  if (start.open && down >= SWIPE_SLOP_PX && down > across * SWIPE_AXIS_RATIO) return -1;
  return 0;
}

/**
 * How far past the slop a finger travels to take the stack all the way:
 * the pill's own height. The front card moves a little less than that (a
 * pill, a 14px gap and back a 16px peek), so it keeps pace with the finger.
 */
export function swipeTravel(start: SwipeStart): number {
  return Math.max(1, start.pillHeight);
}

/** What a claimed swipe means at the pointer's current position. */
export type SwipeRead = {
  /** How far along the travel, 0 to 1, in the swipe's own direction. */
  progress: number;
  /** Where the stack stands: 0 tucked behind the pill, 1 fanned out. */
  fan: number;
  /** How far the pill lifts, in px. Only an upward pull lifts it. */
  lift: number;
};

/**
 * Reads a claimed swipe at `y`. Progress runs from the end of the slop, so
 * the stack starts from where it was the moment the press is claimed, and
 * a drag back past its start reads as no progress at all.
 */
export function readSwipe(start: SwipeStart, direction: -1 | 1, y: number): SwipeRead {
  const moved = direction === 1 ? start.y - y : y - start.y;
  const travel = Math.max(0, moved - SWIPE_SLOP_PX);
  const progress = Math.min(1, travel / swipeTravel(start));
  return {
    progress,
    fan: direction === 1 ? progress : 1 - progress,
    lift: direction === 1 ? Math.min(SWIPE_LIFT_MAX_PX, travel * SWIPE_LIFT_RATE) : 0,
  };
}

/**
 * Whether a release takes the stack the rest of the way (fans it on an
 * upward swipe, tucks it on a downward one). `velocity` is px per ms at the
 * release, positive downward, as `sheetReleaseVelocity` reads it. A flick
 * decides by its direction, so a finger that went most of the way and then
 * flicked back sends the stack back; anything slower decides by how far the
 * finger got.
 */
export function swipeCommits(direction: -1 | 1, progress: number, velocity: number): boolean {
  const along = direction === 1 ? -velocity : velocity;
  if (along > SWIPE_FLING_VELOCITY) return true;
  if (along < -SWIPE_FLING_VELOCITY) return false;
  return progress > SWIPE_COMMIT;
}

/**
 * Whether a press on the band beside the pill may start a swipe.
 *
 * The gaps beside the pill count, the strip under it does not: that strip runs
 * down into the bottom safe area, where the system's own home gesture starts.
 */
export function inSwipeBand(y: number, pillTop: number, pillBottom: number): boolean {
  return y >= pillTop && y <= pillBottom;
}
