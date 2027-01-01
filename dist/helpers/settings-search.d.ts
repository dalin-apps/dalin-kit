/** One setting an app's Settings holds. */
export type SettingsEntry = {
    /** The row's `data-setting` value, unique in the app. */
    id: string;
    /** The row's words, as the row shows them. */
    title: string;
    /** The page's own id, for the app to switch to. */
    page: string;
    /** The page's name, shown under the result. */
    pageLabel: string;
    /** The group heading the row sits under, if any. */
    group?: string;
    /** Words that find the row but don't show: "do not disturb" for quiet hours. */
    aliases?: readonly string[];
    /** The `data-settings-fold` of a folded group the row hides in, opened before the jump. */
    fold?: string;
};
/** Lower case, accents dropped, and anything that isn't a letter or a digit a single space. */
export declare function normalizeSearch(text: string): string;
/**
 * The settings that match `query`, best first. Every word has to appear in
 * the title, the page, the group or an alias. Matches on the title rank
 * first, then a field holding the whole query, then the registry's order.
 */
export declare function searchSettings(query: string, entries: readonly SettingsEntry[]): SettingsEntry[];
/** The event a folded group hears when a jump needs it open. `<SettingsFold>` listens; an app's own fold can too. */
export declare const SETTINGS_FOLD_OPEN_EVENT = "dl-settings-fold-open";
/** The attribute the row takes while its tint fades. */
export declare const SETTING_TINT_ATTR = "data-setting-tint";
/** How long the tint takes: it holds, then fades back to the card over about a second. */
export declare const SETTING_TINT_MS = 1200;
/**
 * Takes the user to a setting once the app has switched to its page: opens
 * the folded group it hides in, waits for its row (`[data-setting=id]`)
 * to draw, scrolls it to the middle, focuses it and tints it in the app's
 * accent. Resolves false if the row never appears.
 */
export declare function revealSetting(entry: Pick<SettingsEntry, "id" | "fold">, { root, timeoutMs }?: {
    root?: ParentNode;
    timeoutMs?: number;
}): Promise<boolean>;
//# sourceMappingURL=settings-search.d.ts.map