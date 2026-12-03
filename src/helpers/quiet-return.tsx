"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { openedByPointer, quietNextFocus } from "./quiet-focus.js";

/** The mark Base UI keeps on a trigger while its surface is open. */
const OPEN_TRIGGER = "[data-popup-open]";

/** What a surface found as it opened. */
type Opening = { byPointer: boolean; before: Element | null };

/**
 * For a surface that hands focus back as it closes: when the pointer opened
 * it, the control that gets focus back wears no ring, however the surface
 * closed. One the keyboard opened is left as it was, ring and all.
 *
 * Call it from a component that mounts as the surface opens and unmounts as
 * it leaves, such as the content inside a Base UI popup. A surface that
 * stays mounted while it is closed passes `open`.
 *
 * It reads how the surface was opened on the render that first sees it
 * open, from the mark `watchInputModality` keeps, and remembers what had
 * focus then. As the surface closes, that control and the triggers Base UI
 * marked open are told to take their next focus quietly
 * (`quietNextFocus`). Whether focus goes back at all, and to what, is still
 * decided by whoever returns it.
 */
export function useQuietReturn(open = true): void {
  const opening = useRef<Opening | null>(null);
  if (!open) opening.current = null;
  else if (opening.current === null && typeof document !== "undefined") {
    opening.current = { byPointer: openedByPointer(), before: document.activeElement };
  }
  useEffect(() => {
    const found = opening.current;
    if (!open || !found?.byPointer) return;
    // Read once the surface is on the page, when its trigger carries the mark.
    const triggers = [...document.querySelectorAll(OPEN_TRIGGER)];
    return () => {
      for (const el of new Set([found.before, ...triggers])) {
        if (el && el !== document.body && el.isConnected) quietNextFocus(el);
      }
    };
  }, [open]);
}

/**
 * `useQuietReturn` as an element, for a surface built from Base UI's parts:
 * put it inside the popup, which mounts as the surface opens.
 *
 *   <Dialog.Popup>
 *     <QuietReturn />
 *     ...
 *   </Dialog.Popup>
 *
 * The kit's own menus, popovers, palette and sheet hold one already.
 */
export function QuietReturn(): ReactNode {
  useQuietReturn();
  return null;
}
