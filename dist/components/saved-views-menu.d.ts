export type SavedView<T> = {
    id: string;
    name: string;
    value: T;
};
export type SavedViewsKind<T> = {
    normalize: (value: T) => T;
    matches: (left: T, right: T) => boolean;
};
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
export declare function SavedViewsMenu<T>({ kind, views, activeId, value, onSelect, onSave, onUpdate, onRename, onDelete, label, className, }: SavedViewsMenuProps<T>): import("react").JSX.Element;
//# sourceMappingURL=saved-views-menu.d.ts.map