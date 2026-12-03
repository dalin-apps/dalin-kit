"use client";

import { useState } from "react";
import type { WordmarkRoll } from "./wordmark.js";

/**
 * Which roll the wordmark plays when its sidebar shows (0.19, the owner's
 * pick for drive on 2026-11-25 and for calendar after it): the full roll
 * greets a launch alone, and every unfold after the sidebar has folded once
 * plays the short one, whoever folded it. Pure.
 */
export function wordmarkRoll(hasFolded: boolean): WordmarkRoll {
  return hasFolded ? "short" : "full";
}

/**
 * The wordmark's roll for a sidebar as drawn. `shown` is whether the
 * sidebar is open on screen. The first fold of any kind ends the launch, so
 * a sidebar that launches folded plays the short roll on its first unfold
 * too.
 *
 * Call it from a component that stays mounted across the fold, such as the
 * shell around the sidebar: one that mounts with each unfold would start
 * over and play the full roll every time.
 *
 *   const roll = useWordmarkRoll(!folded);
 *   <FamilySwitcher app="mail" size={32} folded={folded} rollOut={roll} />
 */
export function useWordmarkRoll(shown: boolean): WordmarkRoll {
  const [hasFolded, setHasFolded] = useState(!shown);
  // Set while rendering, so the unfold that follows a fold already reads short.
  if (!shown && !hasFolded) setHasFolded(true);
  return wordmarkRoll(hasFolded || !shown);
}
