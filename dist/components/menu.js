"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useLayoutEffect, useRef, } from "react";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { QuietReturn } from "../helpers/quiet-return.js";
import { cx, withClass } from "./cx.js";
import { CheckGlyph, ChevronRightGlyph } from "./icons.js";
import { Kbd } from "./kbd.js";
import { ariaKeyShortcuts } from "./key-names.js";
import { renderClosingPositioner } from "./closing-positioner.js";
import { PopupActionsProvider, usePopupActionsRef, ignoreHeldEscape, renderRetainedPopup } from "./open-popups.js";
import { usePoint } from "./point.js";
/**
 * The family's menu: shadcn's Base UI dropdown menu, restyled once and
 * shared. The parts and their props are Base UI's; what the kit adds is the
 * look (menu.css) and five habits:
 *
 * - `<MenuContent>` points at its control with a frosted point. A menu is
 *   anchored, so it points at what opened it. Pass `arrow={false}` for one
 *   that should not.
 * - `<MenuItem variant="destructive">` is the red row.
 * - `<MenuLinkItem>` closes its menu on a click, as a plain row does.
 * - `<MenuShortcut keys>` puts keycaps at the row's right end, and says the
 *   shortcut on the row as `aria-keyshortcuts`.
 * - `<MenuLabel>` is a group's heading, written in sentence case. Base UI
 *   needs it inside a `<MenuGroup>`.
 *
 *   <Menu>
 *     <MenuTrigger>More</MenuTrigger>
 *     <MenuContent>
 *       <MenuItem onClick={reply}><ReplyIcon /> Reply</MenuItem>
 *       <MenuItem onClick={star}><StarIcon /> Star <MenuShortcut keys={["S"]} /></MenuItem>
 *       <MenuSeparator />
 *       <MenuItem variant="destructive" onClick={archive}><ArchiveIcon /> Archive</MenuItem>
 *     </MenuContent>
 *   </Menu>
 *
 * The same rows go in a `<ContextMenuContent>` (context-menu.tsx): a context
 * menu is this menu opened at the pointer, with no arrow.
 */
export function Menu(props) {
    const actionsRef = usePopupActionsRef(props.actionsRef);
    return (_jsx(PopupActionsProvider, { value: actionsRef, children: _jsx(MenuPrimitive.Root, { ...props, actionsRef: actionsRef, onOpenChange: ignoreHeldEscape(props.onOpenChange) }) }));
}
export function MenuTrigger(props) {
    return _jsx(MenuPrimitive.Trigger, { "data-slot": "menu-trigger", ...props });
}
/** How far an anchored surface stands off its control: the arrow's height and a hair. */
export const ARROW_OFFSET_PX = 10;
/** The same for a surface with no arrow. */
export const PLAIN_OFFSET_PX = 4;
/** Whether focus can go back to a menu's trigger: it is on the page and something draws it. */
function showsOnPage(el) {
    if (!el.isConnected || el.getAttribute("aria-hidden") === "true" || el.closest("[hidden], [inert]"))
        return false;
    return typeof el.checkVisibility !== "function" || el.checkVisibility();
}
/**
 * The menu's surface: portal, positioner, the frosted popup, its arrow and its rows.
 *
 * Focus goes back to the trigger as the menu closes, which is Base UI's own
 * rule. A menu the app opens itself, anchored to something else, has a
 * trigger nothing draws (Base UI needs one to place a submenu), and focus
 * sent there is lost. So where the trigger does not show, focus goes back
 * to whatever had it before the menu opened. `finalFocus` wins over both.
 *
 * A menu the pointer opened gives focus back with no ring, however it
 * closed (`<QuietReturn>`, 0.19). One the keyboard opened keeps the ring.
 */
export function MenuContent({ align = "start", alignOffset = 0, side = "bottom", sideOffset, anchor, collisionPadding = 8, collisionAvoidance, sticky, arrow = true, className, children, finalFocus, ...props }) {
    // Read as the rows mount, which is as the menu opens and before Base UI
    // moves focus into it.
    const opened = useRef(null);
    const markOpened = useCallback((list) => {
        if (!list)
            return;
        const active = document.activeElement;
        opened.current = { list, before: active instanceof HTMLElement && active !== document.body ? active : null };
    }, []);
    const point = usePoint();
    const returnFocus = useCallback(() => {
        const from = opened.current;
        if (!from)
            return true;
        // The popup names its trigger, and stays whole as it leaves the page.
        const id = from.list.closest('[role="menu"]')?.getAttribute("aria-labelledby");
        const trigger = id ? document.getElementById(id) : null;
        if (trigger && showsOnPage(trigger))
            return true;
        return from.before && from.before.isConnected ? from.before : false;
    }, []);
    return (_jsx(MenuPrimitive.Portal, { children: _jsxs(MenuPrimitive.Positioner, { render: renderClosingPositioner, className: "dl-menu-positioner", align: align, alignOffset: alignOffset, side: side, sideOffset: sideOffset ?? (arrow ? ARROW_OFFSET_PX : PLAIN_OFFSET_PX), anchor: anchor, collisionPadding: collisionPadding, collisionAvoidance: collisionAvoidance, 
            // Base UI's own, for a menu an app anchors to a point and slides
            // (`CONTEXT_MENU_SLIDE`): with it the slide has no limit, as in
            // <ContextMenuContent>.
            sticky: sticky, children: [arrow ? _jsx(MenuPrimitive.Arrow, { ref: point, className: "dl-point" }) : null, arrow ? _jsx("div", { className: "dl-point-glass", "aria-hidden": true }) : null, _jsxs(MenuPrimitive.Popup, { "data-slot": "menu-content", className: withClass(arrow ? "dl-menu dl-pointed" : "dl-menu", className), finalFocus: finalFocus ?? returnFocus, ...props, render: props.render ?? renderRetainedPopup, children: [_jsx(QuietReturn, {}), _jsx("div", { ref: markOpened, className: "dl-menu-list", children: children })] })] }) }));
}
export function MenuGroup(props) {
    return _jsx(MenuPrimitive.Group, { "data-slot": "menu-group", ...props });
}
/** A group's heading. Write it in sentence case; the kit does not change its case. */
export function MenuLabel({ className, inset, ...props }) {
    return (_jsx(MenuPrimitive.GroupLabel, { "data-slot": "menu-label", "data-inset": inset ? "" : undefined, className: withClass("dl-menu-label", className), ...props }));
}
/** The attribute a picked row, and every menu open as it was picked, carry while the menu closes. */
export const MENU_PICKED_ATTR = "data-picked";
/** How long the marks stay: the blink, the fade and room for a late frame. */
const PICK_MARK_MS = 600;
/** The row a pointer last let go on, and when, for a pick Base UI makes with a click of its own. */
let lastPointerUp = null;
/**
 * Marks a row the pointer picked, and every menu open at that moment (a
 * submenu's parents close with it), so menu.css blinks the row off for
 * `--dl-t-pick` before the menus fade. The marks go a moment after the
 * close, since a menu kept mounted would otherwise carry them into its next
 * close. Paint only: nothing waits on it.
 */
export function markMenuPick(row) {
    const doc = row.ownerDocument;
    const menus = new Set(doc.querySelectorAll(".dl-menu[data-open]"));
    const own = row.closest(".dl-menu");
    if (own)
        menus.add(own);
    const marked = [row, ...menus];
    for (const el of marked)
        el.setAttribute(MENU_PICKED_ATTR, "");
    const view = doc.defaultView;
    view?.setTimeout(() => {
        for (const el of marked)
            el.removeAttribute(MENU_PICKED_ATTR);
    }, PICK_MARK_MS);
}
/**
 * Whether a click on a row came from the pointer. A key's click has no
 * count (`detail` 0). So has the click Base UI sends itself when a press
 * that opened the menu is let go over a row, which the row's own
 * `pointerup` tells apart.
 */
function pointerPick(event) {
    if (event.detail > 0)
        return true;
    const up = lastPointerUp;
    return up !== null && up.row === event.currentTarget && Date.now() - up.at < 500;
}
/** The handlers that mark a pick, laid over the app's own. The filter's ticked rows take them too. */
export function pickHandlers(closes, onClick, onPointerUp) {
    return {
        onPointerUp: (event) => {
            lastPointerUp = { row: event.currentTarget, at: Date.now() };
            onPointerUp?.(event);
        },
        onClick: (event) => {
            if (closes && pointerPick(event))
                markMenuPick(event.currentTarget);
            onClick?.(event);
        },
    };
}
/**
 * A row. A click on it runs `onClick` at once and closes the menu, and a
 * row picked with the pointer blinks off for `--dl-t-pick` (60ms) before the
 * menu fades (menu.css).
 */
export function MenuItem({ className, variant = "default", inset, closeOnClick = true, onClick, onPointerUp, ...props }) {
    const marks = pickHandlers(closeOnClick, onClick, onPointerUp);
    return (_jsx(MenuPrimitive.Item, { "data-slot": "menu-item", "data-variant": variant, "data-inset": inset ? "" : undefined, className: withClass("dl-menu-item", className), closeOnClick: closeOnClick, onClick: marks.onClick, onPointerUp: marks.onPointerUp, ...props }));
}
/**
 * A row that is a link: it navigates, and opens in a new tab on a middle
 * click as a link does. A click closes the menu, as every other row's does:
 * Base UI leaves a link row's menu open, which stays on screen over a link
 * the app handles itself (an in-app route, a new tab). Pass
 * `closeOnClick={false}` to keep it open.
 */
export function MenuLinkItem({ className, variant = "default", inset, closeOnClick = true, onClick, onPointerUp, ...props }) {
    const marks = pickHandlers(closeOnClick, onClick, onPointerUp);
    return (_jsx(MenuPrimitive.LinkItem, { closeOnClick: closeOnClick, onClick: marks.onClick, onPointerUp: marks.onPointerUp, "data-slot": "menu-link-item", "data-variant": variant, "data-inset": inset ? "" : undefined, className: withClass("dl-menu-item", className), ...props }));
}
export function MenuCheckboxItem({ className, children, ...props }) {
    return (_jsxs(MenuPrimitive.CheckboxItem, { "data-slot": "menu-checkbox-item", className: withClass("dl-menu-item", className), ...props, children: [children, _jsx(MenuPrimitive.CheckboxItemIndicator, { className: "dl-menu-end", children: _jsx(CheckGlyph, {}) })] }));
}
export function MenuRadioGroup(props) {
    return _jsx(MenuPrimitive.RadioGroup, { "data-slot": "menu-radio-group", ...props });
}
export function MenuRadioItem({ className, children, ...props }) {
    return (_jsxs(MenuPrimitive.RadioItem, { "data-slot": "menu-radio-item", className: withClass("dl-menu-item", className), ...props, children: [children, _jsx(MenuPrimitive.RadioItemIndicator, { className: "dl-menu-end", children: _jsx(CheckGlyph, {}) })] }));
}
export function MenuSeparator({ className, ...props }) {
    return _jsx(MenuPrimitive.Separator, { "data-slot": "menu-separator", className: withClass("dl-menu-separator", className), ...props });
}
/**
 * A row's shortcut: keycaps at its right end. Renders nothing without a key.
 *
 * The caps are a picture, hidden from a screen reader: left in, a row named
 * "Star" would read "Star S". The shortcut is said on the row instead, as
 * its `aria-keyshortcuts`, which a screen reader announces as a shortcut.
 */
export function MenuShortcut({ keys, children, className, "aria-keyshortcuts": said, ...props }) {
    const caps = useRef(null);
    const none = (!keys || keys.length === 0) && (children === null || children === undefined || children === false);
    const drawn = keys && keys.length > 0 ? keys : typeof children === "string" || typeof children === "number" ? [String(children)] : [];
    const shortcut = none ? "" : (said ?? ariaKeyShortcuts(drawn));
    // The attribute belongs on the row, which is this part's ancestor and not
    // its own element, so it is written there as the caps mount.
    useLayoutEffect(() => {
        const row = caps.current?.closest('[role^="menuitem"]');
        if (!row || !shortcut)
            return;
        row.setAttribute("aria-keyshortcuts", shortcut);
        return () => row.removeAttribute("aria-keyshortcuts");
    }, [shortcut]);
    if (none)
        return null;
    return (_jsx("span", { ref: caps, "data-slot": "menu-shortcut", "aria-hidden": "true", className: cx("dl-menu-end", className), ...props, children: _jsx(Kbd, { keys: keys, children: children }) }));
}
export function MenuSub(props) {
    const actionsRef = usePopupActionsRef(props.actionsRef);
    return (_jsx(PopupActionsProvider, { value: actionsRef, children: _jsx(MenuPrimitive.SubmenuRoot, { ...props, actionsRef: actionsRef, onOpenChange: ignoreHeldEscape(props.onOpenChange) }) }));
}
/** A row that opens a submenu: a chevron ends it. */
export function MenuSubTrigger({ className, inset, children, ...props }) {
    return (_jsxs(MenuPrimitive.SubmenuTrigger, { "data-slot": "menu-sub-trigger", "data-inset": inset ? "" : undefined, className: withClass("dl-menu-item", className), ...props, children: [children, _jsx(ChevronRightGlyph, { className: "dl-menu-end dl-menu-chevron" })] }));
}
/** A submenu's surface: beside its row, with no arrow. */
export function MenuSubContent({ align = "start", 
// The inset (6px) and the edge (1px), so the submenu's first row sits level with the row that opened it.
alignOffset = -7, side = "right", sideOffset = 2, arrow = false, ...props }) {
    return _jsx(MenuContent, { align: align, alignOffset: alignOffset, side: side, sideOffset: sideOffset, arrow: arrow, ...props });
}
export function MenuSearchInput({ onKeyDown, className, ...props }) {
    return (_jsx("input", { ...props, className: cx("dl-menu-search", className), onKeyDown: (event) => {
            onKeyDown?.(event);
            const navigate = ["ArrowUp", "ArrowDown", "Escape"].includes(event.key)
                || ((event.key === "ArrowLeft" || event.key === "ArrowRight") && event.currentTarget.value === "");
            if (!navigate || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
                event.stopPropagation();
        } }));
}
//# sourceMappingURL=menu.js.map