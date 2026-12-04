"use client";

import { useSyncExternalStore } from "react";

/**
 * Tiny module-level store shared by the phone's toast stack, the tap band
 * (toast-band.tsx), the swipe on the nav pill (use-stack-swipe.ts) and the
 * always-mounted `<Toaster>`. Holds four facts:
 *   - `expanded`: whether the stack is fanned out above the nav pill.
 *   - `count`: how many toasts are live, mirrored from the `<Toaster>` (it
 *     owns the authoritative `useSonner` subscription).
 *   - `pins`: how many of them are pinned in view, mirrored the same way.
 *   - `flying`: whether one of them is announcing or diving, mirrored too.
 *
 * On the phone a toast announces above the bottom bar's nav pill and then
 * slots in behind it, so the pill reads as the front card of the stack (see
 * `toast.css`). There's no hover on touch, so the user fans the stack out by
 * tapping the dead space around the bar (the band) or by swiping up on the
 * pill.
 *
 * Why `count` lives here rather than the band reading `useSonner` itself: an
 * app may mount the band only where its bottom bar shows, so the band can
 * remount in the middle of a session, and `useSonner` does NOT replay
 * already-live toasts to a subscriber that mounts late. A toast created
 * during that remount would be invisible to the band's own hook, so the band
 * would never mount and a tap would do nothing. The Toaster lives at the
 * layout root and never unmounts, so the count it pushes here is always
 * right, and the band is correct the instant it mounts.
 */
let expanded = false;
let count = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function setToastsExpanded(value: boolean): void {
  if (expanded === value) return;
  expanded = value;
  emit();
}

export function toggleToastsExpanded(): void {
  setToastsExpanded(!expanded);
}

function getExpanded(): boolean {
  return expanded;
}

/** Whether the stack is fanned out now, for a gesture deciding on the way down. */
export function readToastsExpanded(): boolean {
  return expanded;
}

/** How many toasts are live now, for a gesture deciding whether there is a stack. */
export function readToastCount(): number {
  return count;
}

export function useToastsExpanded(): boolean {
  return useSyncExternalStore(subscribe, getExpanded, () => false);
}

export function setToastCount(value: number): void {
  if (count === value) return;
  count = value;
  emit();
}

function getCount(): number {
  return count;
}

export function useToastCount(): number {
  return useSyncExternalStore(subscribe, getCount, () => 0);
}

/**
 * How many pinned toasts are up, mirrored from the `<Toaster>` like the
 * count. A pinned toast holds over the slivers above a line dock, so the
 * band that would lie on them stands down for it, and behind the pill the
 * band's strip under the pins shows only while a card waits behind them
 * (toast-band.tsx).
 */
let pins = 0;

export function setToastPins(value: number): void {
  if (pins === value) return;
  pins = value;
  emit();
}

function getPins(): number {
  return pins;
}

export function useToastPins(): number {
  return useSyncExternalStore(subscribe, getPins, () => 0);
}

/**
 * Whether a toast is in flight: announcing above the dock, or diving back
 * behind it. Mirrored from the `<Toaster>`, which keeps the clock. The
 * other cards are faded out for that long, so the band's strip over the
 * tucked stack's edge stands down until they are back (toast-band.tsx).
 */
let flying = false;

export function setToastFlying(value: boolean): void {
  if (flying === value) return;
  flying = value;
  emit();
}

function getFlying(): boolean {
  return flying;
}

export function useToastFlying(): boolean {
  return useSyncExternalStore(subscribe, getFlying, () => false);
}
