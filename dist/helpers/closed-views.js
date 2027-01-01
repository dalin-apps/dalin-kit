/**
 * Reopen closed tab (0.42), from T3 Code's closedViewStore and
 * reopenClosedView. A bounded stack of the last 20 views an app closed,
 * newest first, with what it takes to put each back (a folder trail, a
 * scroll position). Reopening drops entries whose owner is gone or that
 * are already open, and skips ones not restorable yet without losing them.
 */
export const CLOSED_VIEWS_LIMIT = 20;
/** Puts a closed view on top, drops an older entry for the same target, and keeps the last `limit`. */
export function pushClosed(entries, entry, limit = CLOSED_VIEWS_LIMIT) {
    return [entry, ...entries.filter((e) => e.target !== entry.target)].slice(0, limit);
}
/**
 * Which entry a reopen restores, and which it drops, newest first: an entry
 * whose owner is `gone` or that is already `open` is dropped; one that is
 * `not-ready` (its owner still loading) is skipped and kept; the first
 * `ready` one is restored.
 */
export function planReopen(entries, state) {
    const drop = [];
    for (const entry of entries) {
        const now = state(entry);
        if (now === "ready")
            return { drop, restore: entry };
        if (now !== "not-ready")
            drop.push(entry.id);
    }
    return { drop, restore: null };
}
function isEntry(value) {
    const e = value;
    return !!e && typeof e.id === "string" && typeof e.owner === "string" && typeof e.target === "string" && typeof e.closedAt === "number" && "view" in e;
}
function load(key, isView, limit) {
    if (!key || typeof localStorage === "undefined")
        return [];
    try {
        const raw = JSON.parse(localStorage.getItem(key) ?? "[]");
        return Array.isArray(raw) ? raw.filter((e) => isEntry(e) && isView(e.view)).slice(0, limit) : [];
    }
    catch {
        return [];
    }
}
let counter = 0;
const newId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `closed-${Date.now()}-${++counter}`);
/**
 * One app's stack of closed views. With `storageKey` it lives in
 * localStorage, so a reload keeps it; `isView` checks each stored view,
 * and entries that fail it are dropped as the stack loads.
 */
export function createClosedViews({ limit = CLOSED_VIEWS_LIMIT, storageKey, isView = (_view) => true, } = {}) {
    let entries = load(storageKey, isView, limit);
    const listeners = new Set();
    const set = (next) => {
        entries = next;
        if (storageKey && typeof localStorage !== "undefined") {
            try {
                localStorage.setItem(storageKey, JSON.stringify(next));
            }
            catch {
                // A full or blocked storage keeps the stack for this session only.
            }
        }
        for (const listener of listeners)
            listener();
    };
    return {
        get: () => entries,
        subscribe: (listener) => {
            listeners.add(listener);
            return () => void listeners.delete(listener);
        },
        /** Remembers a view as it closes. Returns its id. */
        remember: (closed) => {
            const id = newId();
            set(pushClosed(entries, { ...closed, id, closedAt: Date.now() }, limit));
            return id;
        },
        /** Forgets every entry for a target: a tab opened again some other way. */
        forget: (target) => {
            if (entries.some((e) => e.target === target))
                set(entries.filter((e) => e.target !== target));
        },
        remove: (id) => set(entries.filter((e) => e.id !== id)),
        clear: () => set([]),
        /**
         * Reopens the newest view it can: drops the gone and the already open,
         * keeps the not-ready, takes the restored entry off the stack and hands
         * it to `restore`. False when nothing could be reopened.
         */
        reopen: (state, restore) => {
            const plan = planReopen(entries, state);
            const gone = new Set(plan.drop);
            if (plan.restore)
                gone.add(plan.restore.id);
            if (gone.size)
                set(entries.filter((e) => !gone.has(e.id)));
            if (plan.restore)
                restore(plan.restore);
            return plan.restore !== null;
        },
    };
}
//# sourceMappingURL=closed-views.js.map