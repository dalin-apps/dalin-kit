import { type RefObject } from "react";
/**
 * Drops presses on rows that something other than the user just moved, so a
 * thread settling, waking or arriving above the pointer cannot hand its click
 * to the neighbouring row. Call `update` after each commit that can move rows.
 * The list must be positioned so every direct child's offsetTop shares its origin.
 */
export declare function createShiftGuard(list: HTMLElement): {
    update(): void;
    dispose(): void;
};
export declare const createSidebarShiftGuard: typeof createShiftGuard;
export declare function useShiftGuard(list: RefObject<HTMLElement | null>): void;
//# sourceMappingURL=shift-guard.d.ts.map