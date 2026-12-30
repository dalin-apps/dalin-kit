"use client";
import { useEffect, useState } from "react";
export function createLiveRegion(clearAfterMs = 5000) {
    let region = null;
    let timer;
    const clear = () => {
        clearTimeout(timer);
        if (region)
            region.textContent = "";
    };
    const attach = (node) => {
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
        announce(text) {
            if (!region)
                return;
            clearTimeout(timer);
            region.textContent = region.textContent === text ? `${text}\u00A0` : text;
            timer = setTimeout(clear, clearAfterMs);
        },
    };
}
export function useLiveRegion() {
    const [region] = useState(createLiveRegion);
    useEffect(() => () => region.dispose(), [region]);
    return region;
}
//# sourceMappingURL=live-region.js.map