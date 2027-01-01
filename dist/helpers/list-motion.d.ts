/**
 * Rows that slide into place after a list changes (0.41), from T3 Code's
 * Sidebar.motion. After a change, each row that moved slides from where it
 * was over 150ms, travelling 40px at most, and a removed row is cloned and
 * faded where it stood. Nothing animates offscreen or under reduced motion.
 *
 * For notes' sidebar only: the owner limited row travel to that list
 * (T3 Code page, 2027-01-01, "Notes sidebar only"), since drive's
 * 2026-11-25 pick says rows don't travel after a move.
 *
 * It composes with `createShiftGuard`: a slide moves a row with a
 * transform, which leaves `offsetTop` alone, and a fading clone takes no
 * presses. Call the guard's `update` and this one's after the same commit.
 */
import { type RefObject } from "react";
export declare const LIST_MOTION_MS = 150;
/** The farthest a row slides: a row that jumped further starts 40px away. */
export declare const LIST_MOTION_MAX_PX = 40;
/** The clone of a removed row carries this attribute, and the list's own readers skip it. */
export declare const LIST_MOTION_CLONE_ATTR = "data-list-motion-clone";
/** How far a row that moved from `from` to `to` starts from its new place: the move, capped at 40px either way. */
export declare function slideOffset(from: number, to: number, max?: number): number;
/**
 * Watches `list`'s direct children. Call `update()` after every commit that
 * can move rows; `update({ animate: false })` records places without
 * moving anything (a resize, a page switch). The list must be positioned,
 * so every child's `offsetTop` shares its origin.
 */
export declare function createListMotion(list: HTMLElement): {
    update({ animate }?: {
        animate?: boolean;
    }): void;
    dispose(): void;
};
/** `createListMotion` for a React list: updates after every commit, and disposes with the list. */
export declare function useListMotion(list: RefObject<HTMLElement | null>): void;
//# sourceMappingURL=list-motion.d.ts.map