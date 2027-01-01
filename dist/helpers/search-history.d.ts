/**
 * Previous search queries (0.42), from T3 Code's searchQueryHistoryStore:
 * the last 10, newest first, kept in localStorage and shared across tabs.
 * `searchHistorySource` in the components turns them into a palette group.
 */
export declare const SEARCH_HISTORY_LIMIT = 10;
/** Puts a query on top, once, trimmed. An empty query changes nothing. */
export declare function rememberQuery(history: readonly string[], value: string, limit?: number): string[];
/** A stored history read back: strings only, trimmed, without repeats or blanks. */
export declare function readQueries(value: unknown, limit?: number): string[];
/**
 * One search's history. `remember` as a search is run (a result chosen,
 * or Enter on the words); `clear` for Clear search history.
 */
export declare function createSearchHistory(storageKey: string, limit?: number): {
    get: () => readonly string[];
    subscribe: (listener: () => void) => () => void;
    remember: (query: string) => void;
    clear: () => void;
};
export type SearchHistory = ReturnType<typeof createSearchHistory>;
//# sourceMappingURL=search-history.d.ts.map