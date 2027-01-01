/**
 * Previous search queries (0.42), from T3 Code's searchQueryHistoryStore:
 * the last 10, newest first, kept in localStorage and shared across tabs.
 * `searchHistorySource` in the components turns them into a palette group.
 */
export const SEARCH_HISTORY_LIMIT = 10;
/** Puts a query on top, once, trimmed. An empty query changes nothing. */
export function rememberQuery(history, value, limit = SEARCH_HISTORY_LIMIT) {
    const query = value.trim();
    return query ? [query, ...history.filter((q) => q !== query)].slice(0, limit) : [...history];
}
/** A stored history read back: strings only, trimmed, without repeats or blanks. */
export function readQueries(value, limit = SEARCH_HISTORY_LIMIT) {
    if (!Array.isArray(value))
        return [];
    return [...new Set(value.filter((q) => typeof q === "string").map((q) => q.trim()).filter(Boolean))].slice(0, limit);
}
/**
 * One search's history. `remember` as a search is run (a result chosen,
 * or Enter on the words); `clear` for Clear search history.
 */
export function createSearchHistory(storageKey, limit = SEARCH_HISTORY_LIMIT) {
    const read = () => {
        try {
            return readQueries(JSON.parse(localStorage.getItem(storageKey) ?? "[]"), limit);
        }
        catch {
            return [];
        }
    };
    let queries = typeof localStorage === "undefined" ? [] : read();
    const listeners = new Set();
    const tell = () => {
        for (const listener of listeners)
            listener();
    };
    const set = (next) => {
        queries = next;
        try {
            localStorage.setItem(storageKey, JSON.stringify(next));
        }
        catch {
            // Blocked storage keeps the history for this tab only.
        }
        tell();
    };
    // Another tab's search joins this one's list.
    const onStorage = (event) => {
        if (event.key !== storageKey)
            return;
        queries = read();
        tell();
    };
    return {
        get: () => queries,
        subscribe: (listener) => {
            if (listeners.size === 0 && typeof window !== "undefined")
                window.addEventListener("storage", onStorage);
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
                if (listeners.size === 0 && typeof window !== "undefined")
                    window.removeEventListener("storage", onStorage);
            };
        },
        remember: (query) => {
            const next = rememberQuery(queries, query, limit);
            if (next.join("\n") !== queries.join("\n"))
                set(next);
        },
        clear: () => {
            if (queries.length)
                set([]);
        },
    };
}
//# sourceMappingURL=search-history.js.map