"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cx } from "./cx.js";
import { MiddleTruncate } from "./middle-truncate.js";
const suffix = (text) => {
    const chars = Array.from(text);
    return [chars.slice(0, -14).join(""), chars.slice(-14).join("")];
};
export function ContextChip({ label, icon, kind = "file", state = "ready", className, ...props }) {
    return (_jsxs("button", { type: "button", ...props, className: cx("dl-context-chip", className), "aria-label": props["aria-label"] ?? label, "data-kind": kind, "data-state": state, "aria-busy": state === "pending" || undefined, "aria-invalid": state === "invalid" || undefined, children: [icon ? (_jsx("span", { className: "dl-context-chip-icon", "aria-hidden": "true", children: icon })) : null, _jsx(MiddleTruncate, { split: suffix, children: label })] }));
}
//# sourceMappingURL=context-chip.js.map