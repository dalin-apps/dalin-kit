"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ScrollArea as Area } from "@base-ui/react/scroll-area";
export function ScrollArea({ children, viewport, contentClassName, viewportRef, viewportStyle, viewportTabIndex, ...props }) {
    return (_jsxs(Area.Root, { "data-slot": "scroll-area", "data-dl-scroll-area": "", ...props, children: [_jsx(Area.Viewport, { "data-slot": "scroll-area-viewport", render: viewport, ref: viewportRef, style: viewportStyle, tabIndex: viewportTabIndex, children: _jsx(Area.Content, { className: contentClassName, "data-slot": "scroll-area-content", style: { minWidth: 0 }, children: children }) }), _jsx(Area.Scrollbar, { "data-slot": "scroll-area-scrollbar", children: _jsx(Area.Thumb, { "data-slot": "scroll-area-thumb" }) }), _jsx(Area.Scrollbar, { orientation: "horizontal", "data-slot": "scroll-area-scrollbar", children: _jsx(Area.Thumb, { "data-slot": "scroll-area-thumb" }) }), _jsx(Area.Corner, {})] }));
}
//# sourceMappingURL=scroll-area.js.map