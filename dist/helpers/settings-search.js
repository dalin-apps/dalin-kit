/**
 * Searching single settings (0.40), from T3 Code's settingsSearch.ts. Each
 * app supplies its own registry of settings; the kit matches them, and
 * `revealSetting` takes the user to one.
 */
import { focusQuietly } from "./quiet-focus.js";
/** Lower case, accents dropped, and anything that isn't a letter or a digit a single space. */
export function normalizeSearch(text) {
    return text
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}
/** How well the title answers: the whole query, its start, inside it, or every word somewhere in it. */
function titleRank(title, query, words) {
    if (title === query)
        return 5;
    if (title.startsWith(query))
        return 4;
    if (title.includes(query))
        return 3;
    return words.every((word) => title.includes(word)) ? 2 : 0;
}
/**
 * The settings that match `query`, best first. Every word has to appear in
 * the title, the page, the group or an alias. Matches on the title rank
 * first, then a field holding the whole query, then the registry's order.
 */
export function searchSettings(query, entries) {
    const normalized = normalizeSearch(query);
    if (!normalized)
        return [];
    const words = normalized.split(" ");
    return entries
        .flatMap((entry, index) => {
        const title = normalizeSearch(entry.title);
        const fields = [title, normalizeSearch(entry.pageLabel), normalizeSearch(entry.group ?? ""), ...(entry.aliases ?? []).map(normalizeSearch)];
        if (!words.every((word) => fields.some((field) => field.includes(word))))
            return [];
        const rank = Math.max(titleRank(title, normalized, words), fields.some((field) => field.includes(normalized)) ? 1 : 0);
        return [{ entry, index, rank }];
    })
        .sort((a, b) => b.rank - a.rank || a.index - b.index)
        .map(({ entry }) => entry);
}
/** The event a folded group hears when a jump needs it open. `<SettingsFold>` listens; an app's own fold can too. */
export const SETTINGS_FOLD_OPEN_EVENT = "dl-settings-fold-open";
/** The attribute the row takes while its tint fades. */
export const SETTING_TINT_ATTR = "data-setting-tint";
/** How long the tint takes: it holds, then fades back to the card over about a second. */
export const SETTING_TINT_MS = 1200;
const escape = (value) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/["\\]/g, "\\$&"));
function waitFor(find, timeoutMs) {
    return new Promise((resolve) => {
        const started = performance.now();
        const step = () => {
            const found = find();
            if (found || performance.now() - started > timeoutMs)
                resolve(found);
            else
                requestAnimationFrame(step);
        };
        step();
    });
}
/** Marks the row for its tint, once, and clears the mark when the tint ends. */
function tint(row) {
    row.removeAttribute(SETTING_TINT_ATTR);
    void row.offsetWidth; // restart the animation on a second jump to the same row
    row.setAttribute(SETTING_TINT_ATTR, "");
    setTimeout(() => row.removeAttribute(SETTING_TINT_ATTR), SETTING_TINT_MS);
}
/**
 * Takes the user to a setting once the app has switched to its page: opens
 * the folded group it hides in, waits for its row (`[data-setting=id]`)
 * to draw, scrolls it to the middle, focuses it and tints it in the app's
 * accent. Resolves false if the row never appears.
 */
export async function revealSetting(entry, { root = document, timeoutMs = 1500 } = {}) {
    if (entry.fold) {
        const fold = await waitFor(() => root.querySelector(`[data-settings-fold="${escape(entry.fold)}"]`), timeoutMs);
        fold?.dispatchEvent(new CustomEvent(SETTINGS_FOLD_OPEN_EVENT, { bubbles: false }));
    }
    const row = await waitFor(() => root.querySelector(`[data-setting="${escape(entry.id)}"]`), timeoutMs);
    if (!row)
        return false;
    row.scrollIntoView({ block: "center", behavior: "auto" });
    if (!row.hasAttribute("tabindex") && !row.matches("a, button, input, select, textarea"))
        row.tabIndex = -1;
    // Focus with no ring: the tint marks the row (the owner's pick over T3's ring pulse).
    focusQuietly(row);
    tint(row);
    return true;
}
//# sourceMappingURL=settings-search.js.map