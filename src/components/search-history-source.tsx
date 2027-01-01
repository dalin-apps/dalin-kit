"use client";
/**
 * Previous searches as a palette group (0.42), built on the palette's
 * sources. When search opens with nothing typed, the group offers the last
 * queries; picking one puts it back in the field; the last row clears the
 * history. Once a word is typed the group steps aside for the results.
 */
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { SearchHistory } from "../helpers/search-history.js";
import type { PaletteSource } from "./palette-types.js";

export type SearchHistorySourceOptions = {
  /** Puts a query back in the field: the palette's `onQueryChange` setter. */
  restore: (query: string) => void;
  heading?: string;
  clearLabel?: string;
  /** The rows' icon, from the app's own set. */
  icon?: ReactNode;
};

/** A palette source that answers only the empty query, with the history and a Clear row. */
export function searchHistorySource(queries: readonly string[], history: Pick<SearchHistory, "clear">, { restore, heading = "Recent searches", clearLabel = "Clear search history", icon }: SearchHistorySourceOptions): PaletteSource {
  return {
    id: "search-history",
    heading,
    search: (query) => {
      if (query.trim() || queries.length === 0) return [];
      return [
        ...queries.map((q, i) => ({ id: `q${i}:${q}`, title: q, icon, verb: "Search", keepOpen: true, onSelect: () => restore(q) })),
        { id: "clear", title: clearLabel, verb: "Clear", keepOpen: true, onSelect: () => history.clear() },
      ];
    },
  };
}

/**
 * The source for a history, rebuilt whenever the history changes, since
 * the palette asks a source again only when its `sources` change. Put it
 * first in the palette's `sources`.
 */
export function useSearchHistorySource(history: SearchHistory, options: SearchHistorySourceOptions): PaletteSource {
  const queries = useSyncExternalStore(history.subscribe, history.get, history.get);
  const { restore, heading, clearLabel, icon } = options;
  return useMemo(() => searchHistorySource(queries, history, { restore, heading, clearLabel, icon }), [queries, history, restore, heading, clearLabel, icon]);
}
