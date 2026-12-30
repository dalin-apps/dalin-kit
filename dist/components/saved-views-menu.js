"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from "react";
import { Menu, MenuTrigger, MenuContent, MenuItem, MenuSeparator, MenuSearchInput } from "./menu.js";
import { FilterGlyph, CheckGlyph } from "./icons.js";
export function SavedViewsMenu({ kind, views, activeId, value, onSelect, onSave, onUpdate, onRename, onDelete, label = "Saved views", className, }) {
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [name, setName] = useState("");
    const active = views.find((view) => view.id === activeId);
    const dirty = active !== undefined && !kind.matches(kind.normalize(value), kind.normalize(active.value));
    const edit = (mode) => {
        setName(mode === "rename" ? (active?.name ?? "") : "");
        setEditing(mode);
    };
    const submit = () => {
        if (!name.trim())
            return;
        if (editing === "rename" && active)
            onRename(active, name.trim());
        else
            onSave(name.trim(), kind.normalize(value));
        setOpen(false);
        setEditing(null);
    };
    return (_jsxs(Menu, { open: open, onOpenChange: (next) => {
            setOpen(next);
            if (!next)
                setEditing(null);
        }, children: [_jsxs(MenuTrigger, { className: `dl-filter dl-saved-views-trigger ${className ?? ""}`, "aria-label": label, children: [_jsx(FilterGlyph, {}), dirty ? _jsx("span", { className: "dl-dot dl-saved-view-dot", "aria-label": "Unsaved view changes" }) : null] }), _jsx(MenuContent, { arrow: false, children: editing ? (_jsxs(_Fragment, { children: [_jsx(MenuSearchInput, { "aria-label": editing === "rename" ? "View name" : "New view name", autoFocus: true, value: name, onChange: (event) => setName(event.currentTarget.value), onKeyDown: (event) => {
                                if (event.key === "Enter" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
                                    event.preventDefault();
                                    submit();
                                }
                            } }), _jsx(MenuItem, { disabled: !name.trim(), onClick: submit, children: editing === "rename" ? "Rename" : "Save new" })] })) : (_jsxs(_Fragment, { children: [views.map((view) => (_jsxs(MenuItem, { onClick: () => onSelect(view), children: [view.name, view.id === activeId ? _jsx(CheckGlyph, { className: "dl-menu-end" }) : null] }, view.id))), views.length ? _jsx(MenuSeparator, {}) : null, dirty && active ? _jsx(MenuItem, { onClick: () => onUpdate(active, kind.normalize(value)), children: "Update saved view" }) : null, _jsx(MenuItem, { closeOnClick: false, onClick: () => edit("save"), children: "Save new" }), active ? (_jsxs(_Fragment, { children: [_jsx(MenuItem, { closeOnClick: false, onClick: () => edit("rename"), children: "Rename" }), _jsx(MenuItem, { variant: "destructive", onClick: () => onDelete(active), children: "Delete" })] })) : null] })) })] }));
}
//# sourceMappingURL=saved-views-menu.js.map