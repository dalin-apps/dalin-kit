"use client";
import { useCallback, useSyncExternalStore } from "react";
type Clock = { subscribe: (listener: () => void) => () => void; snapshot: () => number };
function createClock(step: number): Clock {
  const listeners = new Set<() => void>();
  let now = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    if (!listeners.size || (typeof document !== "undefined" && document.hidden)) return;
    timer = setTimeout(tick, step - (Date.now() % step));
  };
  const tick = () => {
    const next = Math.floor(Date.now() / step) * step;
    if (next !== now) {
      now = next;
      for (const listener of listeners) listener();
    }
    schedule();
  };
  return {
    snapshot: () => now,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        if (typeof document !== "undefined") document.addEventListener("visibilitychange", tick);
        tick();
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          clearTimeout(timer);
          if (typeof document !== "undefined") document.removeEventListener("visibilitychange", tick);
        }
      };
    },
  };
}
const minuteClock = createClock(60_000);
const secondClock = createClock(1000);
const serverClock = () => 0;
export function useNowMinute(): number {
  return useSyncExternalStore(minuteClock.subscribe, minuteClock.snapshot, serverClock);
}
export function useNowSecond(): number {
  return useSyncExternalStore(secondClock.subscribe, secondClock.snapshot, serverClock);
}
export type RelativeTimeState =
  { status: "missing" } | { status: "invalid" } | { status: "relative"; value: number; unit: Intl.RelativeTimeFormatUnit; text: string };
function parts(timestamp: number, now: number) {
  const elapsed = Math.max(0, now - timestamp);
  const step = elapsed < 60_000 ? 1000 : elapsed < 3600_000 ? 60_000 : elapsed < 86400_000 ? 3600_000 : 86400_000;
  const unit: Intl.RelativeTimeFormatUnit = step === 1000 ? "second" : step === 60_000 ? "minute" : step === 3600_000 ? "hour" : "day";
  return { value: -Math.floor(elapsed / step), unit, delay: step - (elapsed % step) };
}
export function useRelativeTimeState(date: string | number | Date | null, locale?: string): RelativeTimeState {
  const timestamp = date === null ? NaN : typeof date === "number" ? date : new Date(date).getTime();
  const snapshot = useCallback(() => {
    if (!Number.isFinite(timestamp)) return "";
    const { value, unit } = parts(timestamp, Date.now());
    return `${value}:${unit}`;
  }, [timestamp]);
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!Number.isFinite(timestamp)) return () => {};
      let timer: ReturnType<typeof setTimeout> | undefined;
      const tick = () => {
        clearTimeout(timer);
        listener();
        if (!document.hidden)
          timer = setTimeout(
            tick,
            Math.min(2147483647, Math.max(1, timestamp > Date.now() ? timestamp - Date.now() : parts(timestamp, Date.now()).delay)),
          );
      };
      document.addEventListener("visibilitychange", tick);
      tick();
      return () => {
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", tick);
      };
    },
    [timestamp],
  );
  const current = useSyncExternalStore(subscribe, snapshot, () => "0:second");
  if (date === null) return { status: "missing" };
  if (!Number.isFinite(timestamp)) return { status: "invalid" };
  const [valueText, unitText] = current.split(":");
  const value = Number(valueText);
  const unit = unitText as Intl.RelativeTimeFormatUnit;
  return { status: "relative", value, unit, text: new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(value, unit) };
}
