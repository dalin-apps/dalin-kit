"use client";
import { useCallback, useEffect, useRef, useState } from "react";
export function useDelayedStatus(busy: boolean, delayMs = 400, minimumMs = 200): boolean {
  const [shown, setShown] = useState(false);
  const since = useRef(0);
  useEffect(() => {
    if (busy) {
      if (shown) return;
      const timer = setTimeout(() => {
        since.current = Date.now();
        setShown(true);
      }, delayMs);
      return () => clearTimeout(timer);
    }
    if (!shown) return;
    const timer = setTimeout(() => setShown(false), Math.max(0, minimumMs - (Date.now() - since.current)));
    return () => clearTimeout(timer);
  }, [busy, delayMs, minimumMs, shown]);
  return shown;
}
export function useIntentTarget<T>(isListed: (target: T) => boolean, delayMs = 150) {
  const [target, setTarget] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const listed = useRef(isListed);
  listed.current = isListed;
  const valid = target !== null && isListed(target);
  if (target !== null && !valid) setTarget(null);
  const setIntent = useCallback(
    (next: T | null) => {
      clearTimeout(timer.current);
      if (next === null) {
        setTarget(null);
        return;
      }
      timer.current = setTimeout(() => {
        if (listed.current(next)) setTarget(next);
      }, delayMs);
    },
    [delayMs],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return [valid ? target : null, setIntent] as const;
}
