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
export const STAGE_MAX_ZOOM = 8;
/** What a click, Enter or Space zooms to from the fit, and back. */
export const STAGE_CLICK_ZOOM = 2;
/** One press of + or -. */
export const STAGE_KEY_STEP = 1.25;
/** How far an arrow pans a zoomed picture, in px. */
export const STAGE_PAN_STEP = 40;

export type StageView = { scale: number; x: number; y: number };
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

export const FIT: StageView = { scale: 1, x: 0, y: 0 };

/** The picture's size at the fit: contained in the stage, as `object-fit: contain` draws it. */
export function fittedSize(natural: Size, stage: Size): Size {
  if (!natural.width || !natural.height || !stage.width || !stage.height) return { width: 0, height: 0 };
  const fit = Math.min(stage.width / natural.width, stage.height / natural.height);
  return { width: natural.width * fit, height: natural.height * fit };
}

/** Keeps a moved picture over the stage: centred on an axis where it is smaller, edge to edge at most where it is bigger. */
export function clampView(view: StageView, fitted: Size, stage: Size): StageView {
  const room = (picture: number, box: number) => Math.max(0, (picture * view.scale - box) / 2);
  const rx = room(fitted.width, stage.width);
  const ry = room(fitted.height, stage.height);
  const clamp = (v: number, r: number) => Math.min(r, Math.max(-r, v)) || 0;
  return { scale: view.scale, x: clamp(view.x, rx), y: clamp(view.y, ry) };
}

/** A scale in the stage's range, fit to 8x. */
export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(STAGE_MAX_ZOOM, Math.max(1, scale));
}

/**
 * Zooms to `next`, keeping `point` (from the stage's centre) over the same
 * spot of the picture. Left out, the point is the stage's centre.
 */
export function zoomAround(view: StageView, next: number, fitted: Size, stage: Size, point: Point = { x: 0, y: 0 }): StageView {
  const scale = clampScale(next);
  if (scale === 1) return FIT;
  const ratio = scale / view.scale;
  return clampView(
    { scale, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio },
    fitted,
    stage,
  );
}

/** Moves a zoomed picture by a drag's travel. The fit never moves. */
export function panBy(view: StageView, dx: number, dy: number, fitted: Size, stage: Size): StageView {
  if (view.scale <= 1) return FIT;
  return clampView({ scale: view.scale, x: view.x + dx, y: view.y + dy }, fitted, stage);
}

/** A click, Enter or Space: from the fit to 2x at the point, and from any zoom back to the fit. */
export function toggleZoom(view: StageView, fitted: Size, stage: Size, point?: Point): StageView {
  return view.scale > 1 ? FIT : zoomAround(view, STAGE_CLICK_ZOOM, fitted, stage, point);
}

/** A Ctrl or pinch wheel step: smooth, by the wheel's distance in px. */
export function wheelScale(scale: number, deltaY: number, deltaMode = 0, page = 800): number {
  const px = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? page : 1);
  return scale * Math.exp(-px * 0.01);
}

export type StageKeyResult = { view: StageView } | { step: -1 | 1 } | null;

/**
 * What a key does on the stage. + and = zoom in, - zooms out, 0 fits, Enter
 * and Space toggle. The side arrows pan a zoomed picture that is wider than
 * the stage, and otherwise step through the set (`step`). Up and down pan.
 * Null for a key the stage leaves alone.
 */
export function stageKey(key: string, view: StageView, fitted: Size, stage: Size): StageKeyResult {
  switch (key) {
    case "+":
    case "=":
      return { view: zoomAround(view, view.scale * STAGE_KEY_STEP, fitted, stage) };
    case "-":
    case "_":
      return { view: zoomAround(view, view.scale / STAGE_KEY_STEP, fitted, stage) };
    case "0":
      return { view: FIT };
    case "Enter":
    case " ":
      return { view: toggleZoom(view, fitted, stage) };
    case "ArrowLeft":
    case "ArrowRight": {
      const dir = key === "ArrowLeft" ? 1 : -1;
      if (fitted.width * view.scale > stage.width + 0.5) return { view: panBy(view, dir * STAGE_PAN_STEP, 0, fitted, stage) };
      return { step: dir === 1 ? -1 : 1 };
    }
    case "ArrowUp":
    case "ArrowDown":
      if (view.scale <= 1) return null;
      return { view: panBy(view, 0, (key === "ArrowUp" ? 1 : -1) * STAGE_PAN_STEP, fitted, stage) };
    default:
      return null;
  }
}

/** The zoom's label in the bar: "Fit", or the zoom against the fit. */
export function zoomLabel(view: StageView): string {
  return view.scale <= 1 ? "Fit" : `${Math.round(view.scale * 100)}%`;
}
