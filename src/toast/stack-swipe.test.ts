import { describe, expect, it } from "vitest";

import {
  SWIPE_COMMIT,
  SWIPE_FLING_VELOCITY,
  SWIPE_LIFT_MAX_PX,
  SWIPE_SLOP_PX,
  claimSwipe,
  inSwipeBand,
  readSwipe,
  swipeCommits,
  swipeTravel,
  type SwipeStart,
} from "./stack-swipe.js";

/** A press in the middle of a 58px pill whose top edge is at 700. */
const tucked: SwipeStart = { x: 200, y: 729, pillTop: 700, pillHeight: 58, open: false };
const fanned: SwipeStart = { ...tucked, open: true };

describe("claimSwipe", () => {
  it.each([
    ["a tap that never moved", tucked, 200, 729, 0],
    ["a tap that jittered 4px up", tucked, 201, 725, 0],
    ["one pixel short of the slop", tucked, 200, 729 - (SWIPE_SLOP_PX - 1), 0],
    ["the slop, straight up", tucked, 200, 729 - SWIPE_SLOP_PX, 1],
    ["a finger sliding along the tabs", tucked, 240, 719, 0],
    ["up, but no more vertical than 1.5 to 1", tucked, 208, 717, 0],
    ["up and a little across", tucked, 204, 715, 1],
    ["down while tucked is nobody's", tucked, 200, 745, 0],
    ["up while fanned out is nobody's", fanned, 200, 700, 0],
    ["down while fanned out", fanned, 200, 729 + SWIPE_SLOP_PX, -1],
  ] as const)("%s", (_name, start, x, y, claimed) => {
    expect(claimSwipe(start, x, y)).toBe(claimed);
  });
});

describe("readSwipe, upward", () => {
  const travel = swipeTravel(tucked);

  it("travels the pill's own height past the slop", () => {
    expect(travel).toBe(58);
  });

  it("starts from nothing at the end of the slop, with the stack still tucked", () => {
    expect(readSwipe(tucked, 1, 729 - SWIPE_SLOP_PX)).toEqual({ progress: 0, fan: 0, lift: 0 });
  });

  it("follows the finger the whole way, so the stack stands between its two places", () => {
    const half = readSwipe(tucked, 1, 729 - SWIPE_SLOP_PX - travel / 2);
    expect(half.progress).toBe(0.5);
    expect(half.fan).toBe(0.5);
  });

  it("is full at the end of the travel and goes no further", () => {
    expect(readSwipe(tucked, 1, 729 - SWIPE_SLOP_PX - travel).fan).toBe(1);
    expect(readSwipe(tucked, 1, 100).fan).toBe(1);
  });

  it("caps the lift", () => {
    expect(readSwipe(tucked, 1, 729 - SWIPE_SLOP_PX - 40).lift).toBe(SWIPE_LIFT_MAX_PX);
  });

  it("goes back with the finger: a drag back past its start reads as nothing", () => {
    expect(readSwipe(tucked, 1, 729 - SWIPE_SLOP_PX - 40).fan).toBeGreaterThan(0.5);
    expect(readSwipe(tucked, 1, 760)).toEqual({ progress: 0, fan: 0, lift: 0 });
  });
});

describe("readSwipe, downward", () => {
  it("runs the fan from 1 down to 0 over the same travel, and never lifts the pill", () => {
    expect(readSwipe(fanned, -1, 729 + SWIPE_SLOP_PX)).toEqual({ progress: 0, fan: 1, lift: 0 });
    expect(readSwipe(fanned, -1, 729 + SWIPE_SLOP_PX + 29)).toEqual({ progress: 0.5, fan: 0.5, lift: 0 });
    expect(readSwipe(fanned, -1, 729 + SWIPE_SLOP_PX + 58)).toEqual({ progress: 1, fan: 0, lift: 0 });
  });
});

describe("swipeCommits: the release decides", () => {
  it.each([
    ["a slow release short of half the travel goes back", 1, 0.4, 0, false],
    ["exactly half is not past it", 1, SWIPE_COMMIT, 0, false],
    ["a slow release past half the travel goes", 1, 0.6, 0, true],
    ["a flick up goes from anywhere", 1, 0.05, -0.8, true],
    ["a flick down after most of the way up goes back", 1, 0.9, 0.8, false],
    ["just under the flick speed decides by distance", 1, 0.2, -(SWIPE_FLING_VELOCITY - 0.01), false],
    ["a tuck past half goes", -1, 0.7, 0, true],
    ["a tuck short of half goes back", -1, 0.3, 0.1, false],
    ["a flick down tucks from anywhere", -1, 0.05, 0.8, true],
    ["a flick up after most of a tuck keeps the stack out", -1, 0.9, -0.8, false],
  ] as const)("%s", (_name, direction, progress, velocity, goes) => {
    expect(swipeCommits(direction, progress, velocity)).toBe(goes);
  });

  it("flicks at the family's speed, the sheet's", () => {
    expect(SWIPE_FLING_VELOCITY).toBe(0.5);
  });
});

describe("inSwipeBand", () => {
  it("counts the gaps level with the pill and not the strip under it", () => {
    expect(inSwipeBand(700, 700, 758)).toBe(true);
    expect(inSwipeBand(758, 700, 758)).toBe(true);
    expect(inSwipeBand(770, 700, 758)).toBe(false);
    expect(inSwipeBand(690, 700, 758)).toBe(false);
  });
});
