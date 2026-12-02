type Side = "top" | "bottom" | "left" | "right";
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
export declare function pointOutline(width: number, height: number, radius: number, side: Side | null, at: number, half: number, inset: number, origin: number): string;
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
export declare function usePoint(): (point: HTMLElement | null) => (() => void) | undefined;
export {};
//# sourceMappingURL=point.d.ts.map