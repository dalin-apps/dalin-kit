/**
 * Settings search for a Settings rail, and the folded group a jump opens
 * (0.40), from T3 Code's settingsLayout and FoldedSettingsSection. Typing
 * swaps the rail for the matching settings, each with its page under it.
 * A pick clears the field and hands the setting to the app, which switches
 * page and calls `revealSetting`.
 */
import { type ReactNode } from "react";
import { type SettingsEntry } from "../helpers/settings-search.js";
/**
 * The rail with a Search settings field on top. While the field holds
 * words, the rail's own rows give way to results. Up and Down move through
 * them and Enter picks one; Escape clears the field first.
 *
 * `onPick` switches to the setting's page. The jump runs after it, unless
 * `onPick` returns false.
 */
export declare function SettingsRailSearch({ entries, onPick, children, placeholder, }: {
    entries: readonly SettingsEntry[];
    onPick: (entry: SettingsEntry) => void | boolean;
    children: ReactNode;
    placeholder?: string;
}): ReactNode;
/**
 * A folded group of settings: a header with a chevron, the summary while
 * folded, and the rows once open. A jump to a row inside opens it first.
 * An app with a fold of its own listens for `SETTINGS_FOLD_OPEN_EVENT` on
 * an element marked `data-settings-fold`.
 */
export declare function SettingsFold({ id, title, summary, control, children, defaultOpen, }: {
    id: string;
    title: ReactNode;
    summary?: ReactNode;
    /** Something on the header's right, such as the group's own switch. */
    control?: ReactNode;
    children: ReactNode;
    defaultOpen?: boolean;
}): ReactNode;
//# sourceMappingURL=settings-search.d.ts.map