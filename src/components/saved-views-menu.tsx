"use client";
import { useState } from "react";
import { Menu, MenuTrigger, MenuContent, MenuItem, MenuSeparator, MenuSearchInput } from "./menu.js";
import { FilterGlyph, CheckGlyph } from "./icons.js";
export type SavedView<T> = { id: string; name: string; value: T };
export type SavedViewsKind<T> = { normalize: (value: T) => T; matches: (left: T, right: T) => boolean };
export type SavedViewsMenuProps<T> = {
  kind: SavedViewsKind<T>;
  views: readonly SavedView<T>[];
  activeId?: string | null;
  value: T;
  onSelect: (view: SavedView<T>) => void;
  onSave: (name: string, value: T) => void;
  onUpdate: (view: SavedView<T>, value: T) => void;
  onRename: (view: SavedView<T>, name: string) => void;
  onDelete: (view: SavedView<T>) => void;
  label?: string;
  className?: string;
};
export function SavedViewsMenu<T>({
  kind,
  views,
  activeId,
  value,
  onSelect,
  onSave,
  onUpdate,
  onRename,
  onDelete,
  label = "Saved views",
  className,
}: SavedViewsMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<"save" | "rename" | null>(null);
  const [name, setName] = useState("");
  const active = views.find((view) => view.id === activeId);
  const dirty = active !== undefined && !kind.matches(kind.normalize(value), kind.normalize(active.value));
  const edit = (mode: "save" | "rename") => {
    setName(mode === "rename" ? (active?.name ?? "") : "");
    setEditing(mode);
  };
  const submit = () => {
    if (!name.trim()) return;
    if (editing === "rename" && active) onRename(active, name.trim());
    else onSave(name.trim(), kind.normalize(value));
    setOpen(false);
    setEditing(null);
  };
  return (
    <Menu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setEditing(null);
      }}
    >
      <MenuTrigger className={`dl-filter dl-saved-views-trigger ${className ?? ""}`} aria-label={label}>
        <FilterGlyph />
        {dirty ? <span className="dl-dot dl-saved-view-dot" aria-label="Unsaved view changes" /> : null}
      </MenuTrigger>
      <MenuContent arrow={false}>
        {editing ? (
          <>
            <MenuSearchInput
              aria-label={editing === "rename" ? "View name" : "New view name"}
              autoFocus
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <MenuItem disabled={!name.trim()} onClick={submit}>
              {editing === "rename" ? "Rename" : "Save new"}
            </MenuItem>
          </>
        ) : (
          <>
            {views.map((view) => (
              <MenuItem key={view.id} onClick={() => onSelect(view)}>
                {view.name}
                {view.id === activeId ? <CheckGlyph className="dl-menu-end" /> : null}
              </MenuItem>
            ))}
            {views.length ? <MenuSeparator /> : null}
            {dirty && active ? <MenuItem onClick={() => onUpdate(active, kind.normalize(value))}>Update saved view</MenuItem> : null}
            <MenuItem closeOnClick={false} onClick={() => edit("save")}>
              Save new
            </MenuItem>
            {active ? (
              <>
                <MenuItem closeOnClick={false} onClick={() => edit("rename")}>
                  Rename
                </MenuItem>
                <MenuItem variant="destructive" onClick={() => onDelete(active)}>
                  Delete
                </MenuItem>
              </>
            ) : null}
          </>
        )}
      </MenuContent>
    </Menu>
  );
}
