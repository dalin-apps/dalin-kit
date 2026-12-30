import { type PointerEvent, type RefObject } from "react";
export interface ResizeBounds {
    readonly min: number;
    readonly max: number;
}
export interface ResizeSession {
    width: number;
    edge: "left" | "right";
    /** The first `resize` argument is clamped; the second retains pointer intent. */
    bounds: ResizeBounds;
    resize: (width: number, rawWidth: number) => number;
    cancelOnInterrupt?: boolean;
    finish: (width: number, moved: boolean) => void;
    cleanup?: (committed: boolean) => void;
}
export declare function createResizeDrag<T extends HTMLElement>(): {
    ref: (node: T | null) => (() => void) | undefined;
    cancel: () => void;
    refresh(bounds?: ResizeBounds): void;
    begin(event: PointerEvent<T>, start: (event: PointerEvent<T>) => ResizeSession | null): void;
    onPointerMove(event: PointerEvent<T>): void;
    onPointerUp: (event: PointerEvent<T>) => void;
    onPointerCancel: (event: PointerEvent<T>) => void;
    onLostPointerCapture: (event: PointerEvent<T>) => void;
};
/**
 * A pointer drag that resizes along one edge. The session `start` returns owns
 * everything the drag needs, so options read at pointer-down hold for the whole
 * drag. Attach `ref` to the handle so unmounting it abandons the drag.
 */
export declare function useResizeDrag<T extends HTMLElement>(start: (event: PointerEvent<T>) => ResizeSession | null): {
    onPointerDown: (event: PointerEvent<T>) => void;
    ref: (node: T | null) => (() => void) | undefined;
    cancel: () => void;
    refresh(bounds?: ResizeBounds): void;
    onPointerMove(event: PointerEvent<T>): void;
    onPointerUp: (event: PointerEvent<T>) => void;
    onPointerCancel: (event: PointerEvent<T>) => void;
    onLostPointerCapture: (event: PointerEvent<T>) => void;
};
export type ResizableWidthOptions = {
    elementRef: RefObject<HTMLElement | null>;
    width: number;
    min?: number;
    max?: number;
    viewportMargin?: number;
    edge?: "left" | "right";
    onCommit: (width: number) => void;
};
export declare function useResizableWidth({ elementRef, width, min, max, viewportMargin, edge, onCommit, }: ResizableWidthOptions): {
    overshoot: RefObject<number>;
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    ref: (node: HTMLElement | null) => (() => void) | undefined;
    cancel: () => void;
    refresh(bounds?: ResizeBounds): void;
    onPointerMove(event: PointerEvent<HTMLElement>): void;
    onPointerUp: (event: PointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
    onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void;
};
//# sourceMappingURL=resize-drag.d.ts.map