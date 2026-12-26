import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { forwardRef } from "react";
/**
 * The strip pull to sync opens (`createPullToSync`), and any other pull a
 * list has (mail's "Pull up to load older mail"): a wheel and a line of words,
 * height 0 at rest. `pull.css` draws it. The gesture writes its height, words
 * and wheel straight to the DOM, so React renders it once.
 *
 * `closeMs` is how long it takes to close: PULL_CLOSE_MS for pull to sync,
 * 200ms by default. A pull that runs its own wheel sets `data-spinning` on the
 * strip to turn it in CSS.
 */
export const PullStrip = forwardRef(function PullStrip({ label, closeMs, className }, ref) {
    return (_jsxs("div", { ref: ref, className: className ? `dl-pull ${className}` : "dl-pull", "data-animate": "false", "data-ready": "false", "data-spinning": "false", "aria-live": "polite", style: { "--dl-pull-ms": `${closeMs ?? 200}ms` }, children: [_jsx("span", { "data-pull-icon": true, className: "dl-pull-icon", children: _jsxs("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, children: [_jsx("path", { d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" }), _jsx("path", { d: "M21 3v5h-5" }), _jsx("path", { d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" }), _jsx("path", { d: "M8 16H3v5" })] }) }), _jsx("span", { "data-pull-label": true, children: label })] }));
});
//# sourceMappingURL=pull-strip.js.map