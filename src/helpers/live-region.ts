"use client";
import { useEffect, useState } from "react";
export type LiveRegion = ReturnType<typeof createLiveRegion>;
export function createLiveRegion(clearAfterMs = 5000) {
  let region: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    clearTimeout(timer);
    if (region) region.textContent = "";
  };
  const attach = (node: HTMLElement | null) => {
    clearTimeout(timer);
    region = node;
    if (node) {
      node.setAttribute("aria-live", "polite");
      node.setAttribute("aria-atomic", "true");
      node.removeAttribute("role");
    }
  };
  return {
    attach,
    regionRef: attach,
    clear,
    dispose: () => {
      clear();
      region = null;
    },
    announce(text: string) {
      if (!region) return;
      clearTimeout(timer);
      region.textContent = region.textContent === text ? `${text}\u00A0` : text;
      timer = setTimeout(clear, clearAfterMs);
    },
  };
}
export function useLiveRegion(): LiveRegion {
  const [region] = useState(createLiveRegion);
  useEffect(() => () => region.dispose(), [region]);
  return region;
}
