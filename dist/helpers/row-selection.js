/**
 * Picking several rows (0.41), from T3 Code's threadSelectionStore. Ctrl
 * or Cmd toggles a row, Shift selects from the anchor, and a new Shift
 * range replaces only what the last range added, so rows picked with Ctrl
 * stay picked. The open item joins when a selection starts. Pure: every
 * step returns a new state.
 */
const NONE = new Set();
export const EMPTY_ROW_SELECTION = { selected: NONE, anchor: null, range: NONE };
/**
 * Ctrl or Cmd on a row: adds it, or takes it out. Starting a selection
 * from nothing brings the open row along, since it already looks picked.
 */
export function toggleRow(state, key, open = null) {
    const next = new Set(state.selected);
    if (next.size === 0 && open !== null && open !== key)
        next.add(open).add(key);
    else if (next.has(key))
        next.delete(key);
    else
        next.add(key);
    const anchor = next.has(key) ? key : state.anchor === key ? null : state.anchor;
    return { selected: next, anchor, range: anchor === state.anchor ? state.range : NONE };
}
/**
 * Shift on a row: selects from the anchor to it, in the list's order, after
 * taking back what the last range added. With nothing selected, the range
 * starts at the open row. A row missing from `order` is simply added.
 */
export function selectRange(state, key, order, open = null) {
    const anchor = state.selected.size === 0 ? open : state.anchor;
    const next = new Set(state.selected);
    for (const k of state.range)
        next.delete(k);
    const from = anchor === null ? -1 : order.indexOf(anchor);
    const to = order.indexOf(key);
    if (from === -1 || to === -1)
        return { selected: next.add(key), anchor: key, range: NONE };
    const added = order.slice(Math.min(from, to), Math.max(from, to) + 1).filter((k) => !next.has(k));
    return { selected: new Set([...next, ...added]), anchor, range: new Set(added) };
}
/** Takes rows out of the selection: deleted, archived, or gone from the list. */
export function removeRows(state, keys) {
    const gone = new Set(keys);
    const selected = new Set([...state.selected].filter((k) => !gone.has(k)));
    if (selected.size === state.selected.size)
        return state;
    const anchor = state.anchor !== null && gone.has(state.anchor) ? null : state.anchor;
    return { selected, anchor, range: anchor === null ? NONE : new Set([...state.range].filter((k) => !gone.has(k))) };
}
/** What a click on a row means for the selection, or null for a plain click, which opens the row. */
export function clickRow(state, key, modifiers, order, open = null, mac = false) {
    if (modifiers.shiftKey)
        return selectRange(state, key, order, open);
    if (mac ? modifiers.metaKey : modifiers.ctrlKey)
        return toggleRow(state, key, open);
    return null;
}
/** One list's selection, as a small store a component subscribes to. */
export function createRowSelection(initial = EMPTY_ROW_SELECTION) {
    let state = initial;
    const listeners = new Set();
    const set = (next) => {
        if (next === state)
            return;
        state = next;
        for (const listener of listeners)
            listener();
    };
    return {
        get: () => state,
        subscribe: (listener) => {
            listeners.add(listener);
            return () => void listeners.delete(listener);
        },
        toggle: (key, open) => set(toggleRow(state, key, open)),
        range: (key, order, open) => set(selectRange(state, key, order, open)),
        remove: (keys) => set(removeRows(state, keys)),
        clear: () => set(EMPTY_ROW_SELECTION),
        /** Handles a click: true when it changed the selection, false for a plain click the app opens. */
        click: (key, event, order, open, mac) => {
            const next = clickRow(state, key, event, order, open ?? null, mac);
            if (next)
                set(next);
            return next !== null;
        },
    };
}
//# sourceMappingURL=row-selection.js.map