/**
 * Previous searches as a palette group (0.42), built on the palette's
 * sources. When search opens with nothing typed, the group offers the last
 * queries; picking one puts it back in the field; the last row clears the
 * history. Once a word is typed the group steps aside for the results.
 */
import { type ReactNode } from "react";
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
export declare function searchHistorySource(queries: readonly string[], history: Pick<SearchHistory, "clear">, { restore, heading, clearLabel, icon }: SearchHistorySourceOptions): PaletteSource;
/**
 * The source for a history, rebuilt whenever the history changes, since
 * the palette asks a source again only when its `sources` change. Put it
 * first in the palette's `sources`.
 */
export declare function useSearchHistorySource(history: SearchHistory, options: SearchHistorySourceOptions): PaletteSource;
//# sourceMappingURL=search-history-source.d.ts.map