/**
 * The image stage's arithmetic (0.35), from T3 Code's ZoomableImage: zoom
 * that keeps the point under the pointer where it is, and a pan that never
 * lets the picture leave the stage.
 *
 * The picture is drawn fitted to the stage and centred in it, then moved
 * and scaled: `translate(x, y) scale(scale)` around its centre. A point is
 * measured from the stage's centre. Scale 1 is the fit, and the stage goes
 * up to 8x the fit.
 */
export declare const STAGE_MAX_ZOOM = 8;
/** What a click, Enter or Space zooms to from the fit, and back. */
export declare const STAGE_CLICK_ZOOM = 2;
/** One press of + or -. */
export declare const STAGE_KEY_STEP = 1.25;
/** How far an arrow pans a zoomed picture, in px. */
export declare const STAGE_PAN_STEP = 40;
export type StageView = {
    scale: number;
    x: number;
    y: number;
};
export type Size = {
    width: number;
    height: number;
};
export type Point = {
    x: number;
    y: number;
};
export declare const FIT: StageView;
/** The picture's size at the fit: contained in the stage, as `object-fit: contain` draws it. */
export declare function fittedSize(natural: Size, stage: Size): Size;
/** Keeps a moved picture over the stage: centred on an axis where it is smaller, edge to edge at most where it is bigger. */
export declare function clampView(view: StageView, fitted: Size, stage: Size): StageView;
/** A scale in the stage's range, fit to 8x. */
export declare function clampScale(scale: number): number;
/**
 * Zooms to `next`, keeping `point` (from the stage's centre) over the same
 * spot of the picture. Left out, the point is the stage's centre.
 */
export declare function zoomAround(view: StageView, next: number, fitted: Size, stage: Size, point?: Point): StageView;
/** Moves a zoomed picture by a drag's travel. The fit never moves. */
export declare function panBy(view: StageView, dx: number, dy: number, fitted: Size, stage: Size): StageView;
/** A click, Enter or Space: from the fit to 2x at the point, and from any zoom back to the fit. */
export declare function toggleZoom(view: StageView, fitted: Size, stage: Size, point?: Point): StageView;
/** A Ctrl or pinch wheel step: smooth, by the wheel's distance in px. */
export declare function wheelScale(scale: number, deltaY: number, deltaMode?: number, page?: number): number;
export type StageKeyResult = {
    view: StageView;
} | {
    step: -1 | 1;
} | null;
/**
 * What a key does on the stage. + and = zoom in, - zooms out, 0 fits, Enter
 * and Space toggle. The side arrows pan a zoomed picture that is wider than
 * the stage, and otherwise step through the set (`step`). Up and down pan.
 * Null for a key the stage leaves alone.
 */
export declare function stageKey(key: string, view: StageView, fitted: Size, stage: Size): StageKeyResult;
/** The zoom's label in the bar: "Fit", or the zoom against the fit. */
export declare function zoomLabel(view: StageView): string;
//# sourceMappingURL=image-stage.d.ts.map