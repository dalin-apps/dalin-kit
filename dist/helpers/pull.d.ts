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
export declare const PULL_READY_PX = 64;
/** Maximum resisted distance for wheel rotation. */
export declare const PULL_MAX_PX = 100;
/** The strip's height while a sync runs. */
export declare const PULL_OPEN_PX = 32;
/** How long the strip takes to close: the time a phone sheet takes to leave. */
export declare const PULL_CLOSE_MS = 180;
/** One turn of the wheel while a sync runs. */
export declare const PULL_SPIN_MS = 1000;
/**
 * The least the wheel turns after a release, however fast the sync. Below one
 * turn on purpose, like the desktop sync buttons' floor, so the finish closes
 * out one clean rotation.
 */
export declare const PULL_MIN_SPIN_MS = 400;
/** The wheel's turn while the finger pulls, in degrees for each px of strip. */
export declare const PULL_DEG_PER_PX = 4;
/** Half-speed resistance for the strip, capped. */
export declare function pullDistance(dy: number): number;
/** Where the wheel comes to rest: the next full turn at or past its angle, so it never turns back. */
export declare function spinRestAngle(angle: number): number;
/**
 * How the wheel finishes once the sync ends, `elapsedMs` into its spin from
 * `fromDeg`: it keeps the spin's own speed, turns for at least
 * PULL_MIN_SPIN_MS in all, and stops on the next upright angle. A finish of
 * fixed length squeezed up to a whole turn into a fraction of a second, which
 * a fast sync showed as a burst of glitchy spinning.
 */
export declare function spinFinish(fromDeg: number, elapsedMs: number): {
    nowDeg: number;
    restDeg: number;
    durationMs: number;
};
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
/**
 * Runs the strip `strip()` returns. `options()` is read on every event, so an
 * app can pass a ref's current handlers.
 */
export declare function createPullToSync(strip: () => HTMLElement | null, options: () => PullToSyncOptions): PullToSync;
//# sourceMappingURL=pull.d.ts.map