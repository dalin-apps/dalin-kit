import { type ReactNode } from "react";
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
export declare function useQuietReturn(open?: boolean): void;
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
export declare function QuietReturn(): ReactNode;
//# sourceMappingURL=quiet-return.d.ts.map