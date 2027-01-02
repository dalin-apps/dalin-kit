/**
 * The image stage's arithmetic: the point under the pointer stays put, the
 * pan keeps the picture over the stage, and the keys.
 */
import { describe, expect, it } from "vitest";
import {
  FIT,
  STAGE_MAX_ZOOM,
  clampView,
  fittedSize,
  panBy,
  stageKey,
  toggleZoom,
  wheelScale,
  zoomAround,
  zoomLabel,
  type Point,
  type StageView,
} from "./image-stage.js";

const stage = { width: 800, height: 600 };
const fitted = fittedSize({ width: 4000, height: 3000 }, stage);

/** Where a point of the picture (from its centre, at the fit) lands on the stage. */
const land = (view: StageView, u: Point): Point => ({ x: view.x + u.x * view.scale, y: view.y + u.y * view.scale });
/** The picture's point under a stage point. */
const under = (view: StageView, p: Point): Point => ({ x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale });

describe("fittedSize", () => {
  it("contains the picture in the stage", () => {
    expect(fitted).toEqual({ width: 800, height: 600 });
    expect(fittedSize({ width: 1000, height: 250 }, stage)).toEqual({ width: 800, height: 200 });
    expect(fittedSize({ width: 0, height: 0 }, stage)).toEqual({ width: 0, height: 0 });
  });
});

describe("zoomAround", () => {
  it("keeps the point under the pointer where it is", () => {
    const point = { x: 200, y: -100 };
    const before = under(FIT, point);
    const zoomed = zoomAround(FIT, 3, fitted, stage, point);
    expect(land(zoomed, before).x).toBeCloseTo(point.x);
    expect(land(zoomed, before).y).toBeCloseTo(point.y);
    const again = zoomAround(zoomed, 5, fitted, stage, { x: -150, y: 50 });
    const held = under(zoomed, { x: -150, y: 50 });
    expect(land(again, held).x).toBeCloseTo(-150);
    expect(land(again, held).y).toBeCloseTo(50);
  });
  it("stops at 8x and at the fit", () => {
    expect(zoomAround(FIT, 40, fitted, stage).scale).toBe(STAGE_MAX_ZOOM);
    expect(zoomAround({ scale: 3, x: 100, y: 40 }, 0.5, fitted, stage)).toEqual(FIT);
  });
  it("zooms about the centre when no point is given", () => {
    expect(zoomAround(FIT, 2, fitted, stage)).toEqual({ scale: 2, x: 0, y: 0 });
  });
  it("never leaves an edge of the stage uncovered near a corner", () => {
    const view = zoomAround(FIT, 2, fitted, stage, { x: 400, y: 300 });
    // 2x of 800 by 600 leaves 400 by 300 of room each way.
    expect(view).toEqual({ scale: 2, x: -400, y: -300 });
  });
});

describe("panBy and clampView", () => {
  it("moves a zoomed picture, up to its edge", () => {
    const view = { scale: 2, x: 0, y: 0 };
    expect(panBy(view, 50, -20, fitted, stage)).toEqual({ scale: 2, x: 50, y: -20 });
    expect(panBy(view, 5000, 5000, fitted, stage)).toEqual({ scale: 2, x: 400, y: 300 });
  });
  it("never moves the fit", () => {
    expect(panBy(FIT, 50, 50, fitted, stage)).toEqual(FIT);
  });
  it("keeps a narrow picture centred across", () => {
    const tall = fittedSize({ width: 1000, height: 3000 }, stage);
    expect(clampView({ scale: 2, x: 90, y: 90 }, tall, stage)).toEqual({ scale: 2, x: 0, y: 90 });
  });
});

describe("toggleZoom", () => {
  it("goes from the fit to 2x at the point, and back", () => {
    const zoomed = toggleZoom(FIT, fitted, stage, { x: 100, y: 0 });
    expect(zoomed.scale).toBe(2);
    expect(zoomed.x).toBeCloseTo(-100);
    expect(toggleZoom(zoomed, fitted, stage)).toEqual(FIT);
  });
});

describe("wheelScale", () => {
  it("zooms in on a wheel up and out on a wheel down, smoothly", () => {
    expect(wheelScale(1, -100)).toBeCloseTo(Math.E);
    expect(wheelScale(2, 10)).toBeLessThan(2);
    expect(wheelScale(1, -1, 1)).toBeCloseTo(Math.exp(0.16));
  });
});

describe("stageKey", () => {
  it("zooms with + and -, fits with 0 and toggles with Enter", () => {
    const inView = stageKey("+", FIT, fitted, stage);
    expect(inView && "view" in inView && inView.view.scale).toBe(1.25);
    const out = stageKey("-", { scale: 2, x: 0, y: 0 }, fitted, stage);
    expect(out && "view" in out && out.view.scale).toBe(1.6);
    expect(stageKey("0", { scale: 4, x: 10, y: 10 }, fitted, stage)).toEqual({ view: FIT });
    const enter = stageKey("Enter", FIT, fitted, stage);
    expect(enter && "view" in enter && enter.view.scale).toBe(2);
  });
  it("steps through the set with the side arrows at the fit", () => {
    expect(stageKey("ArrowRight", FIT, fitted, stage)).toEqual({ step: 1 });
    expect(stageKey("ArrowLeft", FIT, fitted, stage)).toEqual({ step: -1 });
  });
  it("pans a zoomed picture with the arrows instead", () => {
    expect(stageKey("ArrowRight", { scale: 2, x: 0, y: 0 }, fitted, stage)).toEqual({ view: { scale: 2, x: -40, y: 0 } });
    expect(stageKey("ArrowUp", { scale: 2, x: 0, y: 0 }, fitted, stage)).toEqual({ view: { scale: 2, x: 0, y: 40 } });
    expect(stageKey("ArrowUp", FIT, fitted, stage)).toBeNull();
  });
  it("leaves other keys alone", () => {
    expect(stageKey("a", FIT, fitted, stage)).toBeNull();
  });
});

describe("zoomLabel", () => {
  it("reads Fit, then the zoom against the fit", () => {
    expect(zoomLabel(FIT)).toBe("Fit");
    expect(zoomLabel({ scale: 2.5, x: 0, y: 0 })).toBe("250%");
  });
});
