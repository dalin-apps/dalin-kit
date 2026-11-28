/**
 * The keys that fold and open an app's sidebar: Option+Space on a Mac,
 * Alt+Space elsewhere, and Ctrl/Cmd+Shift+Space as the second binding.
 *
 * A bare Space is not one of them. It types a space, scrolls the page and
 * presses the focused button, so it stays free for those jobs.
 *
 * Neither chord types anything, so an app fires it anywhere, a text field
 * included. Windows takes Alt+Space for the window's system menu before the
 * page sees it, which is why the second chord exists: it gets through on
 * every platform.
 *
 * Three rules hold the match together. The physical key comes from `code`,
 * because macOS reports Option+Space as a non-breaking space (U+00A0) in
 * `key`, and `key` is only the fallback for a synthetic event with no `code`.
 * Alt held with Ctrl is refused, because Windows reports AltGr as both, and
 * typing an accented letter on an international layout must never fold the
 * sidebar. Shift is required on the Ctrl/Cmd chord, so a bare Ctrl+Space
 * stays with the input method switcher (and, in notes, with checking off a
 * to-do).
 */

export type SidebarShortcutEvent = Pick<
  KeyboardEvent,
  "altKey" | "code" | "ctrlKey" | "key" | "metaKey" | "shiftKey"
>;

/** The main binding, in `shortcutLabel`'s names: ⌥Space on a Mac, Alt+Space on a PC. */
export const SIDEBAR_SHORTCUT = ["Alt", "Space"] as const;

/** The binding that gets past Windows: ⌘⇧Space on a Mac, Ctrl+Shift+Space on a PC. */
export const SIDEBAR_SHORTCUT_FALLBACK = ["Mod", "Shift", "Space"] as const;

/** Whether a keydown is Option/Alt+Space or Ctrl/Cmd+Shift+Space. */
export function isSidebarShortcut(event: SidebarShortcutEvent): boolean {
  if (event.code !== "Space" && event.key !== " ") return false;
  const mod = event.metaKey || event.ctrlKey;
  if (event.altKey) return !mod;
  return mod && event.shiftKey;
}
