"use client";
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useContext, useLayoutEffect, useRef, Children, isValidElement, useEffect, useId, useState, } from "react";
import { cx } from "./cx.js";
import { CheckGlyph, ChevronRightGlyph } from "./icons.js";
export function SaveMark({ status, saveId, onRetry, className }) {
    const [phase, setPhase] = useState("idle");
    useEffect(() => {
        let timer;
        let end;
        if (status === "saving") {
            setPhase("idle");
            timer = setTimeout(() => setPhase("saving"), 400);
        }
        else if (status === "saved") {
            setPhase("saved");
            timer = setTimeout(() => setPhase("fade"), 2000);
            end = setTimeout(() => setPhase("idle"), 2200);
        }
        else
            setPhase(status);
        return () => {
            clearTimeout(timer);
            clearTimeout(end);
        };
    }, [status, saveId]);
    return (_jsx("span", { className: cx("dl-save-mark", className), children: _jsx("span", { className: "dl-save-mark-content", "data-phase": phase, "aria-live": "polite", "aria-atomic": "true", children: phase === "saving" ? ("Saving…") : phase === "saved" || phase === "fade" ? (_jsxs(_Fragment, { children: [_jsx(CheckGlyph, {}), "Saved"] })) : phase === "error" ? (_jsxs(_Fragment, { children: ["Not saved", onRetry ? (_jsx("button", { type: "button", onClick: onRetry, children: "Try again" })) : null] })) : null }) }));
}
function plainText(children) {
    return Children.toArray(children)
        .map((child) => typeof child === "string" || typeof child === "number"
        ? String(child)
        : isValidElement(child)
            ? plainText(child.props.children)
            : "")
        .join(" ");
}
const SettingsQuery = createContext("");
export function SettingsFilter({ children }) {
    const [query, setQuery] = useState("");
    const [empty, setEmpty] = useState(false);
    const root = useRef(null);
    const term = query.trim().toLocaleLowerCase();
    useLayoutEffect(() => {
        const panel = root.current;
        if (!panel || !term) {
            setEmpty(false);
            return;
        }
        const update = () => {
            const sections = panel.querySelectorAll(".st-group-wrap, .dl-folded-settings");
            let found = false;
            for (const section of sections) {
                if (section.parentElement?.closest(".dl-folded-settings"))
                    continue;
                const folded = section.classList.contains("dl-folded-settings");
                const matches = folded ? !section.hidden : section.textContent?.toLocaleLowerCase().includes(term);
                section.toggleAttribute("data-dl-filtered", !matches);
                if (matches)
                    found = true;
            }
            setEmpty(!found);
        };
        update();
        const observer = new MutationObserver(update);
        observer.observe(panel, {
            childList: true,
            characterData: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["hidden"],
        });
        return () => {
            observer.disconnect();
            panel.querySelectorAll("[data-dl-filtered]").forEach((el) => el.removeAttribute("data-dl-filtered"));
        };
    }, [term]);
    return (_jsx(SettingsQuery.Provider, { value: term, children: _jsxs("div", { className: "dl-filter-scope", ref: root, children: [_jsx("input", { type: "search", value: query, onChange: (e) => setQuery(e.currentTarget.value), placeholder: "Filter settings", "aria-label": "Filter settings" }), empty && _jsx("p", { role: "status", children: "No matching settings" }), children] }) }));
}
export function FoldedSettingsSection({ title, query = "", searchText, searchMatches, defaultOpen = false, open, onOpenChange, children, className, ...props }) {
    const [ownOpen, setOwnOpen] = useState(defaultOpen);
    const id = useId();
    const inherited = useContext(SettingsQuery);
    const asked = query.trim().toLocaleLowerCase() || inherited;
    const content = useRef(null);
    const [bodyText, setBodyText] = useState("");
    useLayoutEffect(() => {
        if (asked)
            setBodyText(content.current?.textContent ?? "");
    }, [asked, children]);
    const matches = searchMatches ??
        `${plainText(title)} ${searchText ?? plainText(children)} ${bodyText}`.toLocaleLowerCase().includes(asked);
    const expanded = (open ?? ownOpen) || (!!asked && matches);
    return (_jsxs("section", { ...props, hidden: props.hidden || (!!asked && !matches), className: cx("dl-folded-settings", className), children: [_jsxs("button", { className: "dl-folded-settings-trigger", type: "button", "aria-expanded": expanded, "aria-controls": id, onClick: () => {
                    const next = !expanded;
                    setOwnOpen(next);
                    onOpenChange?.(next);
                }, children: [_jsx(ChevronRightGlyph, {}), title] }), _jsx("div", { ref: content, id: id, hidden: !expanded, children: children })] }));
}
export function ListRowLayout({ label, value, action, className, children, ...props }) {
    return (_jsx("div", { ...props, className: cx("dl-adaptive-row", className), children: _jsxs("div", { className: "dl-adaptive-row-inner", children: [_jsx("div", { className: "dl-adaptive-row-label", children: label }), value !== undefined ? _jsx("div", { className: "dl-adaptive-row-value", children: value }) : null, action ? _jsx("div", { className: "dl-adaptive-row-action", children: action }) : null, children] }) }));
}
//# sourceMappingURL=settings-feedback.js.map