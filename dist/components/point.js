"use client";
import { useCallback } from "react";
function sideOf(name) {
    if (name === "top" || name === "bottom")
        return name;
    if (name === "right" || name === "inline-end")
        return "right";
    if (name === "left" || name === "inline-start")
        return "left";
    return null;
}
const n = (v) => Number(v.toFixed(2));
/**
 * The outline of a surface and its point, `inset` px in from the edge, as
 * an SVG path. The surface is `width` by `height` with corners of `radius`;
 * the point stands on the edge facing away from `side` (Base UI's side is
 * where the surface sits from its control), its centre `at` px along that
 * edge, its base running `half` px either side and its tip `half` px out.
 * Moving the outline in by `inset` keeps the point's edges parallel, so its
 * half width shrinks by inset times (root 2 less 1). The tip is softened
 * over 1.1px each way. Coordinates are shifted by `origin`.
 */
export function pointOutline(width, height, radius, side, at, half, inset, origin) {
    const d = inset;
    const r = Math.max(radius - d, 0);
    const h = half - d * (Math.SQRT2 - 1);
    const c = Math.min(1.1, h / 2);
    const L = d, T = d, R = width - d, B = height - d;
    const o = (x, y) => `${n(x + origin)} ${n(y + origin)}`;
    const arc = (x, y) => (r > 0 ? `A ${n(r)} ${n(r)} 0 0 1 ${o(x, y)}` : `L ${o(x, y)}`);
    const parts = [`M ${o(L + r, T)}`];
    if (side === "bottom")
        parts.push(`L ${o(at - h, T)} L ${o(at - c, T - h + c)} Q ${o(at, T - h)} ${o(at + c, T - h + c)} L ${o(at + h, T)}`);
    parts.push(`L ${o(R - r, T)}`, arc(R, T + r));
    if (side === "left")
        parts.push(`L ${o(R, at - h)} L ${o(R + h - c, at - c)} Q ${o(R + h, at)} ${o(R + h - c, at + c)} L ${o(R, at + h)}`);
    parts.push(`L ${o(R, B - r)}`, arc(R - r, B));
    if (side === "top")
        parts.push(`L ${o(at + h, B)} L ${o(at + c, B + h - c)} Q ${o(at, B + h)} ${o(at - c, B + h - c)} L ${o(at - h, B)}`);
    parts.push(`L ${o(L + r, B)}`, arc(L, B - r));
    if (side === "right")
        parts.push(`L ${o(L, at + h)} L ${o(L - h + c, at + c)} Q ${o(L - h, at)} ${o(L - h + c, at - c)} L ${o(L, at - h)}`);
    parts.push(`L ${o(L, T + r)}`, arc(L + r, T), "Z");
    return parts.join(" ");
}
/**
 * Makes a surface and its point one piece of frosted glass (menu.css, "The
 * point"). Put the ref on Base UI's Arrow, with the glass layer and the
 * surface after it in the positioner:
 *
 *   const point = usePoint();
 *   <Tooltip.Positioner>
 *     <Tooltip.Arrow ref={point} className="dl-point" />
 *     <div className="dl-point-glass" aria-hidden />
 *     <Tooltip.Popup className="dl-pointed">...</Tooltip.Popup>
 *   </Tooltip.Positioner>
 *
 * The Arrow draws nothing. The ref reads where Base UI put it and cuts the
 * glass to the surface and its point, with the edge line as a 1px band just
 * inside, sets the glass to grow from the point, and writes --dl-point-at
 * and --dl-point-half on the surface, which cuts its shadow where the point
 * stands. It follows the point as Base UI
 * moves it, and the surface as it changes size. The kit's menus and
 * popovers do this themselves.
 */
export function usePoint() {
    return useCallback((point) => {
        if (!point)
            return undefined;
        const parent = point.parentElement;
        if (!parent)
            return undefined;
        const sync = () => {
            // Base UI puts focus guards among the positioner's children, so each
            // part is found by its class rather than by its place.
            const surface = parent.querySelector(":scope > .dl-pointed");
            const glass = parent.querySelector(":scope > .dl-point-glass");
            if (!(surface instanceof HTMLElement))
                return;
            const side = sideOf(point.getAttribute("data-side"));
            const across = side === "top" || side === "bottom";
            const at = across
                ? point.offsetLeft + point.offsetWidth / 2 - surface.offsetLeft
                : point.offsetTop + point.offsetHeight / 2 - surface.offsetTop;
            const half = point.offsetWidth * Math.SQRT1_2;
            surface.style.setProperty("--dl-point-at", `${n(at)}px`);
            surface.style.setProperty("--dl-point-half", `${n(half)}px`);
            if (!(glass instanceof HTMLElement))
                return;
            const width = surface.offsetWidth;
            const height = surface.offsetHeight;
            const radius = parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 0;
            const margin = Math.ceil(half) + 2;
            const outer = pointOutline(width, height, radius, side, at, half, 0, margin);
            const inner = pointOutline(width, height, radius, side, at, half, 1, margin);
            glass.style.left = `${surface.offsetLeft - margin}px`;
            glass.style.top = `${surface.offsetTop - margin}px`;
            glass.style.width = `${width + margin * 2}px`;
            glass.style.height = `${height + margin * 2}px`;
            glass.style.borderRadius = "0";
            glass.style.clipPath = `path("${outer}")`;
            // It grows from the point, where Base UI starts the surface's own growth.
            const base = side === "bottom" ? [at, 0] : side === "top" ? [at, height] : side === "right" ? [0, at] : side === "left" ? [width, at] : [width / 2, height / 2];
            glass.style.transformOrigin = `${n(base[0] + margin)}px ${n(base[1] + margin)}px`;
            glass.style.setProperty("--dl-point-ring", `path(evenodd, "${outer} ${inner}")`);
        };
        sync();
        // Base UI moves the point by its inline style, and names a new side when
        // the surface flips. The surface's size follows its content.
        const watch = new MutationObserver(sync);
        watch.observe(point, { attributes: true, attributeFilter: ["style", "data-side"] });
        const surface = parent.querySelector(":scope > .dl-pointed");
        const resize = typeof ResizeObserver === "undefined" || !surface ? null : new ResizeObserver(sync);
        if (resize && surface)
            resize.observe(surface);
        return () => {
            watch.disconnect();
            resize?.disconnect();
        };
    }, []);
}
//# sourceMappingURL=point.js.map