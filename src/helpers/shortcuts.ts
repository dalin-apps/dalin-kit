/**
 * One shortcut table and a dispatcher with scopes (0.34), from T3 Code's
 * keybindings and shortcuts/dispatcher.
 *
 * The table says which keys run which command, and when. The same table
 * writes the keycaps a menu row, a tooltip or a palette row draws, so a
 * hint can't drift from the key that works. The dispatcher decides who gets
 * a key: each part of the app registers the commands it handles while it is
 * on screen, the newest scope wins, and a handler that returns `false`
 * passes the key down to the scope under it. Focus (a text field, an open
 * menu, a dialog) is read at the moment of the press, so no popup has to
 * remember to join a list of layers.
 *
 *   setShortcutTable(createShortcutTable([...FAMILY_SHORTCUTS, { command: "mail.archive", keys: ["E"], when: "!editableFocus" }]));
 *   useEffect(() => registerCommands({ "settings.open": openSettings, "mail.archive": archive }), []);
 *
 * There is no rebinding: the owner picked "Kit table and scopes, no
 * rebinding" on 2027-01-01. Each app's table is its own code.
 */
import { alertDialogOpen } from "./confirm.js";
import { isMacPlatform, shortcutLabelFor } from "./shortcut-label.js";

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
export const FAMILY_SHORTCUTS: readonly ShortcutBinding[] = [
  { command: "settings.open", keys: ["Mod", ","] },
  { command: "shortcuts.open", keys: ["Mod", "."] },
  { command: "account.open", keys: ["Mod", "/"] },
  { command: "palette.open", keys: ["/"], when: "!editableFocus && !menuOpen && !dialogOpen" },
];

const MODIFIERS = new Set(["Mod", "Ctrl", "Shift", "Alt"]);

type Chord = { mod: boolean; ctrl: boolean; shift: boolean; alt: boolean; key: string };

function chordOf(keys: readonly string[]): Chord {
  const key = keys.find((k) => !MODIFIERS.has(k)) ?? "";
  return {
    mod: keys.includes("Mod"),
    ctrl: keys.includes("Ctrl"),
    shift: keys.includes("Shift"),
    alt: keys.includes("Alt"),
    key: normalKey(key),
  };
}

/** A key's name in one spelling: letters lower case, Space for " ". */
function normalKey(key: string): string {
  if (key === " " || key === "Spacebar") return "space";
  return key.toLowerCase();
}

/** The key an event names, reading the physical key where Option or Shift changed the character. */
function eventKeys(event: ShortcutEvent): string[] {
  const out = [normalKey(event.key)];
  const code = event.code ?? "";
  if (code.startsWith("Key")) out.push(code.slice(3).toLowerCase());
  else if (code.startsWith("Digit")) out.push(code.slice(5));
  else if (code === "Space") out.push("space");
  return out;
}

/** A printed symbol already carries its Shift: "?" is Shift+/ on one layout and not on another. */
const isSymbol = (key: string) => key.length === 1 && !/[a-z0-9]/.test(key);

/** Whether an event is this chord on this platform. */
export function matchesChord(event: ShortcutEvent, keys: readonly string[], mac: boolean): boolean {
  const chord = chordOf(keys);
  if (!chord.key) return false;
  const wantMeta = mac && chord.mod;
  const wantCtrl = chord.ctrl || (!mac && chord.mod);
  if (event.metaKey !== wantMeta || event.ctrlKey !== wantCtrl || event.altKey !== chord.alt) return false;
  const names = eventKeys(event);
  // Option on a Mac types a character of its own (⌥K is "˚"), so with Alt
  // held the physical key is what counts.
  const key = chord.alt ? names[names.length - 1] : names[0];
  if (isSymbol(chord.key)) return names.includes(chord.key) && (chord.shift ? event.shiftKey : true);
  return key === chord.key && event.shiftKey === chord.shift;
}

// The `when` clause: identifiers, !, &&, || and brackets.
type WhenNode =
  | { type: "id"; name: string }
  | { type: "not"; node: WhenNode }
  | { type: "and" | "or"; left: WhenNode; right: WhenNode };

const whenCache = new Map<string, WhenNode>();

/** Reads a clause once. A clause it can't read throws, so a typo fails at load and not at a press. */
export function parseWhen(clause: string): WhenNode {
  const cached = whenCache.get(clause);
  if (cached) return cached;
  const tokens = clause.match(/&&|\|\||[!()]|[A-Za-z_][\w.]*/g) ?? [];
  if (tokens.join("") !== clause.replace(/\s+/g, "")) throw new Error(`Can't read the when clause "${clause}"`);
  let at = 0;
  const or = (): WhenNode => {
    let left = and();
    while (tokens[at] === "||") {
      at++;
      left = { type: "or", left, right: and() };
    }
    return left;
  };
  const and = (): WhenNode => {
    let left = unary();
    while (tokens[at] === "&&") {
      at++;
      left = { type: "and", left, right: unary() };
    }
    return left;
  };
  const unary = (): WhenNode => {
    const token = tokens[at++];
    if (token === "!") return { type: "not", node: unary() };
    if (token === "(") {
      const node = or();
      if (tokens[at++] !== ")") throw new Error(`Can't read the when clause "${clause}"`);
      return node;
    }
    if (!token || !/^[A-Za-z_]/.test(token)) throw new Error(`Can't read the when clause "${clause}"`);
    return { type: "id", name: token };
  };
  const node = or();
  if (at !== tokens.length) throw new Error(`Can't read the when clause "${clause}"`);
  whenCache.set(clause, node);
  return node;
}

function evaluate(node: WhenNode, context: ShortcutContext): boolean {
  switch (node.type) {
    case "id":
      return node.name === "true" || (node.name !== "false" && Boolean(context[node.name]));
    case "not":
      return !evaluate(node.node, context);
    case "and":
      return evaluate(node.left, context) && evaluate(node.right, context);
    case "or":
      return evaluate(node.left, context) || evaluate(node.right, context);
  }
}

/** Whether a `when` holds in a context. An absent clause always does. */
export function whenHolds(when: ShortcutWhen | undefined, context: ShortcutContext): boolean {
  if (when === undefined) return true;
  return typeof when === "function" ? when(context) : evaluate(parseWhen(when), context);
}

export type ShortcutTable = {
  readonly bindings: readonly ShortcutBinding[];
  /**
   * The command this event runs, among those `accept` takes, in a context
   * read only once a chord matched. The last binding wins where two match.
   */
  resolve: (
    event: ShortcutEvent,
    readContext: () => ShortcutContext,
    accept?: (command: string) => boolean,
    mac?: boolean,
  ) => string | null;
  /** A command's first chord, in `shortcutLabel`'s names. Empty when it has none. */
  keysFor: (command: string) => readonly string[];
};

/** A table from its bindings. Every `when` clause is read here, so a bad one throws at once. */
export function createShortcutTable(bindings: readonly ShortcutBinding[]): ShortcutTable {
  for (const binding of bindings) if (typeof binding.when === "string") parseWhen(binding.when);
  const list = [...bindings];
  return {
    bindings: list,
    resolve(event, readContext, accept, mac = pageIsMac()) {
      let context: ShortcutContext | null = null;
      for (let index = list.length - 1; index >= 0; index--) {
        const binding = list[index]!;
        if (accept && !accept(binding.command)) continue;
        if (!matchesChord(event, binding.keys, mac)) continue;
        context ??= readContext();
        if (whenHolds(binding.when, context)) return binding.command;
      }
      return null;
    },
    keysFor(command) {
      return list.find((binding) => binding.command === command)?.keys ?? [];
    },
  };
}

function pageIsMac(): boolean {
  return typeof navigator !== "undefined" && isMacPlatform(navigator.platform || navigator.userAgent || "");
}

let table: ShortcutTable = createShortcutTable(FAMILY_SHORTCUTS);

/** The app's table, in place of the family's set alone. Start it from `FAMILY_SHORTCUTS`. */
export function setShortcutTable(next: ShortcutTable): void {
  table = next;
}

/** The table the dispatcher and the keycaps read. */
export function shortcutTable(): ShortcutTable {
  return table;
}

const MAC_CAPS: Record<string, string> = { Mod: "⌘", Ctrl: "⌃", Shift: "⇧", Alt: "⌥", " ": "Space" };
const PC_CAPS: Record<string, string> = { Mod: "Ctrl", Ctrl: "Ctrl", Shift: "Shift", Alt: "Alt", " ": "Space" };

/** The caps one chord draws, one per key: ["⌘", ","] on a Mac, ["Ctrl", ","] elsewhere. */
export function capsFor(keys: readonly string[], mac: boolean): string[] {
  const names = mac ? MAC_CAPS : PC_CAPS;
  return keys.map((key) => names[key] ?? (key.length === 1 ? key.toUpperCase() : key));
}

/** A command's caps for `<Kbd keys>` or a palette row's `keys`, from the table. Empty when it has no key. */
export function shortcutCaps(command: string, mac = pageIsMac()): string[] {
  return capsFor(table.keysFor(command), mac);
}

/** A command's chord as one string, for a tooltip's `<TipKey>`: "⌘," or "Ctrl+,". Empty when it has no key. */
export function commandLabel(command: string, mac = pageIsMac()): string {
  const keys = table.keysFor(command);
  return keys.length ? shortcutLabelFor(mac, keys.map((key) => (key.length === 1 ? key.toUpperCase() : key))) : "";
}

// The dispatcher.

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

type Scope = { handlers: CommandHandlers; options: CommandScopeOptions };

const bubbling: Scope[] = [];
const capturing: Scope[] = [];
const listening = new WeakSet<Window>();

const EDITABLE = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="range"]), textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';

/** Whether an element takes typing. */
export function isEditable(target: EventTarget | null): boolean {
  return target instanceof Element && (target.matches(EDITABLE) || (target as HTMLElement).isContentEditable === true);
}

/**
 * An open dialog: one that says it is modal, the kit's own `<Dialog>` (Base
 * UI's dialog popup never sets `aria-modal`, so it is found by its slot and
 * Base UI's `data-open`), or any alert dialog. One on its way out is left out.
 */
const DIALOG_OPEN = [
  '[role="dialog"][aria-modal="true"]:not([data-ending-style])',
  '[data-slot="dialog"][data-open]:not([data-ending-style])',
  '[role="alertdialog"]:not([data-ending-style])',
].join(", ");

/** The kit's four names, read from the page at a press. */
export function readFocusContext(event: Pick<KeyboardEvent, "target">, doc: Document | undefined = typeof document === "undefined" ? undefined : document): ShortcutContext {
  const open = (selector: string) => !!doc?.querySelector(selector);
  return {
    editableFocus: isEditable(event.target) || isEditable(doc?.activeElement ?? null),
    menuOpen: open('[role="menu"]:not([data-ending-style]):not([hidden]), [role="listbox"][data-open]'),
    dialogOpen: open(DIALOG_OPEN),
    alertOpen: alertDialogOpen(doc),
  };
}

function handlerFor(scope: Scope, event: KeyboardEvent): CommandHandler | undefined {
  if (event.isComposing || event.keyCode === 229) return undefined;
  const { handlers, options } = scope;
  const command = (options.table ?? table).resolve(
    event,
    () => ({ ...readFocusContext(event), ...options.context?.() }) as ShortcutContext,
    (candidate) => handlers[candidate] !== undefined,
  );
  return command === null ? undefined : handlers[command];
}

function runScope(scope: Scope, event: KeyboardEvent): boolean {
  if (scope.options.when && !scope.options.when(event)) return false;
  if (scope.options.onKeyDown && scope.options.onKeyDown(event) !== false) return true;
  const handler = handlerFor(scope, event);
  if (!handler) return false;
  if (handler(event) === false) return false;
  // The command took the key: nothing else acts on it, the browser's own
  // default (typing it, a menu, a find bar) and the other listener included.
  event.preventDefault();
  return true;
}

function runScopes(scopes: readonly Scope[], event: KeyboardEvent): void {
  // An alert dialog owns the keyboard: its own buttons take Enter and Space,
  // and no global shortcut runs behind it.
  if (alertDialogOpen(event.view?.document ?? undefined)) return;
  for (let index = scopes.length - 1; index >= 0; index--) {
    if (event.defaultPrevented) return;
    const scope = scopes[index];
    if (scope && runScope(scope, event)) return;
  }
}

function listen(view: Window): void {
  if (listening.has(view)) return;
  listening.add(view);
  view.addEventListener("keydown", (event) => runScopes(capturing, event), true);
  view.addEventListener("keydown", (event) => runScopes(bubbling, event));
}

/**
 * Registers the commands a part of the app handles while it is on screen.
 * Returns the function that takes them off. The newest scope hears a key
 * first, and a handler returning `false` passes it down.
 */
export function registerCommands(handlers: CommandHandlers, options: CommandScopeOptions = {}): () => void {
  if (typeof window !== "undefined") listen(window);
  const list = options.capture ? capturing : bubbling;
  const scope: Scope = { handlers, options };
  list.push(scope);
  return () => {
    const index = list.lastIndexOf(scope);
    if (index !== -1) list.splice(index, 1);
  };
}

/**
 * Whether a bubbling scope would run a command for this keydown, for a
 * widget that would otherwise swallow the key (an editor, a terminal, a
 * PDF viewer). It asks before it eats the key, and lets it through when
 * this is true.
 */
export function hasCommandForKeyDown(event: KeyboardEvent): boolean {
  return bubbling.some((scope) => (!scope.options.when || scope.options.when(event)) && handlerFor(scope, event) !== undefined);
}
