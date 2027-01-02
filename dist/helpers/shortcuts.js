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
/**
 * The family's shared set, picked on 2026-11-23: ⌘, Settings, ⌘. the
 * shortcuts sheet, ⌘/ the account, / the palette. Calendar keeps ? as well
 * and drive keeps Space and U: those go in the app's own table.
 */
export const FAMILY_SHORTCUTS = [
    { command: "settings.open", keys: ["Mod", ","] },
    { command: "shortcuts.open", keys: ["Mod", "."] },
    { command: "account.open", keys: ["Mod", "/"] },
    { command: "palette.open", keys: ["/"], when: "!editableFocus && !menuOpen && !dialogOpen" },
];
const MODIFIERS = new Set(["Mod", "Ctrl", "Shift", "Alt"]);
function chordOf(keys) {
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
function normalKey(key) {
    if (key === " " || key === "Spacebar")
        return "space";
    return key.toLowerCase();
}
/** The key an event names, reading the physical key where Option or Shift changed the character. */
function eventKeys(event) {
    const out = [normalKey(event.key)];
    const code = event.code ?? "";
    if (code.startsWith("Key"))
        out.push(code.slice(3).toLowerCase());
    else if (code.startsWith("Digit"))
        out.push(code.slice(5));
    else if (code === "Space")
        out.push("space");
    return out;
}
/** A printed symbol already carries its Shift: "?" is Shift+/ on one layout and not on another. */
const isSymbol = (key) => key.length === 1 && !/[a-z0-9]/.test(key);
/** Whether an event is this chord on this platform. */
export function matchesChord(event, keys, mac) {
    const chord = chordOf(keys);
    if (!chord.key)
        return false;
    const wantMeta = mac && chord.mod;
    const wantCtrl = chord.ctrl || (!mac && chord.mod);
    if (event.metaKey !== wantMeta || event.ctrlKey !== wantCtrl || event.altKey !== chord.alt)
        return false;
    const names = eventKeys(event);
    // Option on a Mac types a character of its own (⌥K is "˚"), so with Alt
    // held the physical key is what counts.
    const key = chord.alt ? names[names.length - 1] : names[0];
    if (isSymbol(chord.key))
        return names.includes(chord.key) && (chord.shift ? event.shiftKey : true);
    return key === chord.key && event.shiftKey === chord.shift;
}
const whenCache = new Map();
/** Reads a clause once. A clause it can't read throws, so a typo fails at load and not at a press. */
export function parseWhen(clause) {
    const cached = whenCache.get(clause);
    if (cached)
        return cached;
    const tokens = clause.match(/&&|\|\||[!()]|[A-Za-z_][\w.]*/g) ?? [];
    if (tokens.join("") !== clause.replace(/\s+/g, ""))
        throw new Error(`Can't read the when clause "${clause}"`);
    let at = 0;
    const or = () => {
        let left = and();
        while (tokens[at] === "||") {
            at++;
            left = { type: "or", left, right: and() };
        }
        return left;
    };
    const and = () => {
        let left = unary();
        while (tokens[at] === "&&") {
            at++;
            left = { type: "and", left, right: unary() };
        }
        return left;
    };
    const unary = () => {
        const token = tokens[at++];
        if (token === "!")
            return { type: "not", node: unary() };
        if (token === "(") {
            const node = or();
            if (tokens[at++] !== ")")
                throw new Error(`Can't read the when clause "${clause}"`);
            return node;
        }
        if (!token || !/^[A-Za-z_]/.test(token))
            throw new Error(`Can't read the when clause "${clause}"`);
        return { type: "id", name: token };
    };
    const node = or();
    if (at !== tokens.length)
        throw new Error(`Can't read the when clause "${clause}"`);
    whenCache.set(clause, node);
    return node;
}
function evaluate(node, context) {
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
export function whenHolds(when, context) {
    if (when === undefined)
        return true;
    return typeof when === "function" ? when(context) : evaluate(parseWhen(when), context);
}
/** A table from its bindings. Every `when` clause is read here, so a bad one throws at once. */
export function createShortcutTable(bindings) {
    for (const binding of bindings)
        if (typeof binding.when === "string")
            parseWhen(binding.when);
    const list = [...bindings];
    return {
        bindings: list,
        resolve(event, readContext, accept, mac = pageIsMac()) {
            let context = null;
            for (let index = list.length - 1; index >= 0; index--) {
                const binding = list[index];
                if (accept && !accept(binding.command))
                    continue;
                if (!matchesChord(event, binding.keys, mac))
                    continue;
                context ??= readContext();
                if (whenHolds(binding.when, context))
                    return binding.command;
            }
            return null;
        },
        keysFor(command) {
            return list.find((binding) => binding.command === command)?.keys ?? [];
        },
    };
}
function pageIsMac() {
    return typeof navigator !== "undefined" && isMacPlatform(navigator.platform || navigator.userAgent || "");
}
let table = createShortcutTable(FAMILY_SHORTCUTS);
/** The app's table, in place of the family's set alone. Start it from `FAMILY_SHORTCUTS`. */
export function setShortcutTable(next) {
    table = next;
}
/** The table the dispatcher and the keycaps read. */
export function shortcutTable() {
    return table;
}
const MAC_CAPS = { Mod: "⌘", Ctrl: "⌃", Shift: "⇧", Alt: "⌥", " ": "Space" };
const PC_CAPS = { Mod: "Ctrl", Ctrl: "Ctrl", Shift: "Shift", Alt: "Alt", " ": "Space" };
/** The caps one chord draws, one per key: ["⌘", ","] on a Mac, ["Ctrl", ","] elsewhere. */
export function capsFor(keys, mac) {
    const names = mac ? MAC_CAPS : PC_CAPS;
    return keys.map((key) => names[key] ?? (key.length === 1 ? key.toUpperCase() : key));
}
/** A command's caps for `<Kbd keys>` or a palette row's `keys`, from the table. Empty when it has no key. */
export function shortcutCaps(command, mac = pageIsMac()) {
    return capsFor(table.keysFor(command), mac);
}
/** A command's chord as one string, for a tooltip's `<TipKey>`: "⌘," or "Ctrl+,". Empty when it has no key. */
export function commandLabel(command, mac = pageIsMac()) {
    const keys = table.keysFor(command);
    return keys.length ? shortcutLabelFor(mac, keys.map((key) => (key.length === 1 ? key.toUpperCase() : key))) : "";
}
const bubbling = [];
const capturing = [];
const listening = new WeakSet();
const EDITABLE = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="range"]), textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
/** Whether an element takes typing. */
export function isEditable(target) {
    return target instanceof Element && (target.matches(EDITABLE) || target.isContentEditable === true);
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
export function readFocusContext(event, doc = typeof document === "undefined" ? undefined : document) {
    const open = (selector) => !!doc?.querySelector(selector);
    return {
        editableFocus: isEditable(event.target) || isEditable(doc?.activeElement ?? null),
        menuOpen: open('[role="menu"]:not([data-ending-style]):not([hidden]), [role="listbox"][data-open]'),
        dialogOpen: open(DIALOG_OPEN),
        alertOpen: alertDialogOpen(doc),
    };
}
function handlerFor(scope, event) {
    if (event.isComposing || event.keyCode === 229)
        return undefined;
    const { handlers, options } = scope;
    const command = (options.table ?? table).resolve(event, () => ({ ...readFocusContext(event), ...options.context?.() }), (candidate) => handlers[candidate] !== undefined);
    return command === null ? undefined : handlers[command];
}
function runScope(scope, event) {
    if (scope.options.when && !scope.options.when(event))
        return false;
    if (scope.options.onKeyDown && scope.options.onKeyDown(event) !== false)
        return true;
    const handler = handlerFor(scope, event);
    if (!handler)
        return false;
    if (handler(event) === false)
        return false;
    // The command took the key: nothing else acts on it, the browser's own
    // default (typing it, a menu, a find bar) and the other listener included.
    event.preventDefault();
    return true;
}
function runScopes(scopes, event) {
    // An alert dialog owns the keyboard: its own buttons take Enter and Space,
    // and no global shortcut runs behind it.
    if (alertDialogOpen(event.view?.document ?? undefined))
        return;
    for (let index = scopes.length - 1; index >= 0; index--) {
        if (event.defaultPrevented)
            return;
        const scope = scopes[index];
        if (scope && runScope(scope, event))
            return;
    }
}
function listen(view) {
    if (listening.has(view))
        return;
    listening.add(view);
    view.addEventListener("keydown", (event) => runScopes(capturing, event), true);
    view.addEventListener("keydown", (event) => runScopes(bubbling, event));
}
/**
 * Registers the commands a part of the app handles while it is on screen.
 * Returns the function that takes them off. The newest scope hears a key
 * first, and a handler returning `false` passes it down.
 */
export function registerCommands(handlers, options = {}) {
    if (typeof window !== "undefined")
        listen(window);
    const list = options.capture ? capturing : bubbling;
    const scope = { handlers, options };
    list.push(scope);
    return () => {
        const index = list.lastIndexOf(scope);
        if (index !== -1)
            list.splice(index, 1);
    };
}
/**
 * Whether a bubbling scope would run a command for this keydown, for a
 * widget that would otherwise swallow the key (an editor, a terminal, a
 * PDF viewer). It asks before it eats the key, and lets it through when
 * this is true.
 */
export function hasCommandForKeyDown(event) {
    return bubbling.some((scope) => (!scope.options.when || scope.options.when(event)) && handlerFor(scope, event) !== undefined);
}
//# sourceMappingURL=shortcuts.js.map