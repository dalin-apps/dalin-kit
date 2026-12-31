"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { SelectionToolbar } from "../components/selection-toolbar.js";
const COPIED_MS = 1200;
/**
 * Clip-aware selection toolbar for text, Markdown and document previews.
 * Copies the selected quote and confirms inline with a 1200ms check icon,
 * with no toast.
 */
export function PreviewSelectionBar({ containerRef }) {
    const [copied, setCopied] = useState(false);
    const timer = useRef(null);
    useEffect(() => {
        return () => {
            if (timer.current !== null)
                clearTimeout(timer.current);
        };
    }, []);
    const copyQuote = () => {
        const text = window.getSelection()?.toString() ?? "";
        if (!text.trim())
            return;
        const write = navigator.clipboard?.writeText
            ? navigator.clipboard.writeText(text)
            : Promise.reject(new Error("Clipboard unavailable"));
        void write.then(() => {
            setCopied(true);
            if (timer.current !== null)
                clearTimeout(timer.current);
            timer.current = setTimeout(() => {
                timer.current = null;
                setCopied(false);
            }, COPIED_MS);
        }, () => undefined);
    };
    return (_jsx(SelectionToolbar, { containerRef: containerRef, "aria-label": "Text selection actions", children: _jsx("button", { type: "button", "aria-label": copied ? "Copied quote" : "Copy quote", title: copied ? "Copied" : "Copy quote", onClick: copyQuote, children: copied ? _jsx(Check, { "aria-hidden": true, size: 15 }) : _jsx(Copy, { "aria-hidden": true, size: 15 }) }) }));
}
//# sourceMappingURL=preview-selection-bar.js.map