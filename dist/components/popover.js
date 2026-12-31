"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { QuietReturn } from "../helpers/quiet-return.js";
import { withClass } from "./cx.js";
import { ARROW_OFFSET_PX, PLAIN_OFFSET_PX } from "./menu.js";
import { renderClosingPositioner } from "./closing-positioner.js";
import { PopupActionsProvider, usePopupActionsRef, ignoreHeldEscape, renderRetainedPopup } from "./open-popups.js";
import { usePoint } from "./point.js";
/**
 * The family's popover: shadcn's Base UI popover on the same frosted surface
 * as the menu, with the same frosted point at its control. It holds whatever the app
 * puts in it, 12px in; the width is the app's.
 *
 *   <Popover>
 *     <PopoverTrigger>Share</PopoverTrigger>
 *     <PopoverContent style={{ width: 288 }}>
 *       <PopoverTitle>Share this page</PopoverTitle>
 *       <PopoverDescription>Anyone with the link can read it.</PopoverDescription>
 *     </PopoverContent>
 *   </Popover>
 */
export function Popover(props) {
    const actionsRef = usePopupActionsRef(props.actionsRef);
    return (_jsx(PopupActionsProvider, { value: actionsRef, children: _jsx(PopoverPrimitive.Root, { ...props, actionsRef: actionsRef, onOpenChange: ignoreHeldEscape(props.onOpenChange) }) }));
}
export function PopoverTrigger(props) {
    return _jsx(PopoverPrimitive.Trigger, { "data-slot": "popover-trigger", ...props });
}
export function PopoverContent({ align = "center", alignOffset = 0, side = "bottom", sideOffset, anchor, collisionPadding = 8, arrow = true, className, children, ...props }) {
    const point = usePoint();
    return (_jsx(PopoverPrimitive.Portal, { children: _jsxs(PopoverPrimitive.Positioner, { render: renderClosingPositioner, className: "dl-menu-positioner", align: align, alignOffset: alignOffset, side: side, sideOffset: sideOffset ?? (arrow ? ARROW_OFFSET_PX : PLAIN_OFFSET_PX), anchor: anchor, collisionPadding: collisionPadding, children: [arrow ? _jsx(PopoverPrimitive.Arrow, { ref: point, className: "dl-point" }) : null, arrow ? _jsx("div", { className: "dl-point-glass", "aria-hidden": true }) : null, _jsxs(PopoverPrimitive.Popup, { "data-slot": "popover-content", className: withClass(arrow ? "dl-popover dl-pointed" : "dl-popover", className), ...props, render: props.render ?? renderRetainedPopup, children: [_jsx(QuietReturn, {}), children] })] }) }));
}
export function PopoverTitle({ className, ...props }) {
    return _jsx(PopoverPrimitive.Title, { "data-slot": "popover-title", className: withClass("dl-popover-title", className), ...props });
}
export function PopoverDescription({ className, ...props }) {
    return (_jsx(PopoverPrimitive.Description, { "data-slot": "popover-description", className: withClass("dl-popover-description", className), ...props }));
}
export function PopoverClose(props) {
    return _jsx(PopoverPrimitive.Close, { "data-slot": "popover-close", ...props });
}
//# sourceMappingURL=popover.js.map