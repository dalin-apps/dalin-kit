/** How far a press travels before it stops being a tap and is claimed. */
export declare const SWIPE_SLOP_PX = 10;
/** The most the pill lifts under an upward pull. */
export declare const SWIPE_LIFT_MAX_PX = 6;
/**
 * How far along the travel a release has to be for the stack to go the rest
 * of the way: past half of it. Short of that it goes back.
 */
export declare const SWIPE_COMMIT = 0.5;
/**
 * A release faster than this, in px per ms, decides by its direction alone:
 * along the swipe it goes, against it it goes back. The family's flick
 * speed, the sheet's (sheet-release.ts).
 */
export declare const SWIPE_FLING_VELOCITY = 0.5;
/**
 * How long a claimed swipe swallows the click that may follow it. Browsers
 * send none for a touch that travelled; this is the backstop.
 */
export declare const SWIPE_CLICK_GUARD_MS = 400;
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
export declare function claimSwipe(start: SwipeStart, x: number, y: number): -1 | 0 | 1;
/**
 * How far past the slop a finger travels to take the stack all the way:
 * the pill's own height. The front card moves a little less than that (a
 * pill, a 14px gap and back a 16px peek), so it keeps pace with the finger.
 */
export declare function swipeTravel(start: SwipeStart): number;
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
export declare function readSwipe(start: SwipeStart, direction: -1 | 1, y: number): SwipeRead;
/**
 * Whether a release takes the stack the rest of the way (fans it on an
 * upward swipe, tucks it on a downward one). `velocity` is px per ms at the
 * release, positive downward, as `sheetReleaseVelocity` reads it. A flick
 * decides by its direction, so a finger that went most of the way and then
 * flicked back sends the stack back; anything slower decides by how far the
 * finger got.
 */
export declare function swipeCommits(direction: -1 | 1, progress: number, velocity: number): boolean;
/**
 * Whether a press on the band beside the pill may start a swipe.
 *
 * The gaps beside the pill count, the strip under it does not: that strip runs
 * down into the bottom safe area, where the system's own home gesture starts.
 */
export declare function inSwipeBand(y: number, pillTop: number, pillBottom: number): boolean;
//# sourceMappingURL=stack-swipe.d.ts.map