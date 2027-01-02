/** What a `when` clause can read. The kit fills the four below at each press; an app adds its own. */
export type ShortcutContext = {
    /** Focus is in a text field, a `<select>` or an editable region. */
    editableFocus: boolean;
    /** A menu or a listbox is open. */
    menuOpen: boolean;
    /** A modal dialog or sheet is open. */
    dialogOpen: boolean;
    /** An alert dialog (the kit's confirm) is open. Global shortcuts stand down while one is. */
    alertOpen: boolean;
    [name: string]: boolean;
};
/**
 * When a binding applies: a predicate, or a clause over the context's names
 * with `!`, `&&`, `||` and brackets, as T3 Code writes them:
 * `"!editableFocus && !menuOpen"`.
 */
export type ShortcutWhen = string | ((context: ShortcutContext) => boolean);
export type ShortcutBinding = {
    /** The command's name, as the handlers name it: "settings.open". */
    command: string;
    /**
     * The chord, in `shortcutLabel`'s names: `Mod` for ⌘ on a Mac and Ctrl
     * elsewhere, `Ctrl` for Control everywhere, `Shift`, `Alt`, then one key
     * as `KeyboardEvent.key` names it (`"K"`, `","`, `"/"`, `"Enter"`,
     * `"ArrowUp"`, `"Space"`).
     */
    keys: readonly string[];
    /** When it applies. Always, unless given. */
    when?: ShortcutWhen;
};
/** The event fields a match reads, so a test can pass a plain object. */
export type ShortcutEvent = Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;
/**
 * The family's shared set, picked on 2026-11-23: ⌘, Settings, ⌘. the
 * shortcuts sheet, ⌘/ the account, / the palette. Calendar keeps ? as well
 * and drive keeps Space and U: those go in the app's own table.
 */
export declare const FAMILY_SHORTCUTS: readonly ShortcutBinding[];
/** Whether an event is this chord on this platform. */
export declare function matchesChord(event: ShortcutEvent, keys: readonly string[], mac: boolean): boolean;
type WhenNode = {
    type: "id";
    name: string;
} | {
    type: "not";
    node: WhenNode;
} | {
    type: "and" | "or";
    left: WhenNode;
    right: WhenNode;
};
/** Reads a clause once. A clause it can't read throws, so a typo fails at load and not at a press. */
export declare function parseWhen(clause: string): WhenNode;
/** Whether a `when` holds in a context. An absent clause always does. */
export declare function whenHolds(when: ShortcutWhen | undefined, context: ShortcutContext): boolean;
export type ShortcutTable = {
    readonly bindings: readonly ShortcutBinding[];
    /**
     * The command this event runs, among those `accept` takes, in a context
     * read only once a chord matched. The last binding wins where two match.
     */
    resolve: (event: ShortcutEvent, readContext: () => ShortcutContext, accept?: (command: string) => boolean, mac?: boolean) => string | null;
    /** A command's first chord, in `shortcutLabel`'s names. Empty when it has none. */
    keysFor: (command: string) => readonly string[];
};
/** A table from its bindings. Every `when` clause is read here, so a bad one throws at once. */
export declare function createShortcutTable(bindings: readonly ShortcutBinding[]): ShortcutTable;
/** The app's table, in place of the family's set alone. Start it from `FAMILY_SHORTCUTS`. */
export declare function setShortcutTable(next: ShortcutTable): void;
/** The table the dispatcher and the keycaps read. */
export declare function shortcutTable(): ShortcutTable;
/** The caps one chord draws, one per key: ["⌘", ","] on a Mac, ["Ctrl", ","] elsewhere. */
export declare function capsFor(keys: readonly string[], mac: boolean): string[];
/** A command's caps for `<Kbd keys>` or a palette row's `keys`, from the table. Empty when it has no key. */
export declare function shortcutCaps(command: string, mac?: boolean): string[];
/** A command's chord as one string, for a tooltip's `<TipKey>`: "⌘," or "Ctrl+,". Empty when it has no key. */
export declare function commandLabel(command: string, mac?: boolean): string;
/**
 * Return `false` to pass the key to the next scope down. Anything else,
 * nothing included, means the key was handled: a table command's key then
 * has its default prevented by the dispatcher, so the `/` that opens a
 * palette is never typed into the palette's field.
 */
export type CommandHandler = (event: KeyboardEvent) => boolean | void;
export type CommandHandlers = Record<string, CommandHandler | undefined>;
export type CommandScopeOptions = {
    /** Read at the press: a scope whose guard fails is skipped. */
    when?: (event: KeyboardEvent) => boolean;
    /** Names the kit can't know (`readerOpen`, `listFocus`), read at the press, beside the kit's four. */
    context?: () => Partial<ShortcutContext>;
    /**
     * Hear the key in the capture phase, before a focused widget that swallows
     * it. A capture scope runs before every bubbling one.
     */
    capture?: boolean;
    /**
     * For a key that is not a command in the table (Escape, a bare arrow):
     * runs before the lookup. It must return `false` for every key it leaves
     * alone, since returning nothing counts as handled and stops the key
     * there, this scope's own table included. It owns the key's default: the
     * dispatcher prevents nothing for it, so Escape still reaches a dialog
     * that listens for it.
     */
    onKeyDown?: CommandHandler;
    /** A table for this scope alone. The app's table, unless given. */
    table?: ShortcutTable;
};
/** Whether an element takes typing. */
export declare function isEditable(target: EventTarget | null): boolean;
/** The kit's four names, read from the page at a press. */
export declare function readFocusContext(event: Pick<KeyboardEvent, "target">, doc?: Document | undefined): ShortcutContext;
/**
 * Registers the commands a part of the app handles while it is on screen.
 * Returns the function that takes them off. The newest scope hears a key
 * first, and a handler returning `false` passes it down.
 */
export declare function registerCommands(handlers: CommandHandlers, options?: CommandScopeOptions): () => void;
/**
 * Whether a bubbling scope would run a command for this keydown, for a
 * widget that would otherwise swallow the key (an editor, a terminal, a
 * PDF viewer). It asks before it eats the key, and lets it through when
 * this is true.
 */
export declare function hasCommandForKeyDown(event: KeyboardEvent): boolean;
export {};
//# sourceMappingURL=shortcuts.d.ts.map