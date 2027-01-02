"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, } from "react";
import { reducesMotion } from "../helpers/motion.js";
import { pushBackEntry } from "./back-entry.js";
import { cx } from "./cx.js";
import { ChevronLeftGlyph } from "./icons.js";
import { sheetReleaseVelocity } from "./sheet-release.js";
import { useSheetPagesHost } from "./sheet.js";
import { SHEET_PAGE_MS, backSheetPage, currentSheetPage, popToSheetPage, pushSheetPage, sheetPageAxis, sheetPageDragHeight, sheetPageEdgeStart, sheetPageGoesBack, sheetPageReturn, sheetPageSettleMs, sheetPageTurn, } from "./sheet-pages-stack.js";
const PagesContext = createContext(null);
/** The stack a part sits in, and the moves on it. Inside `<SheetPages>` only. */
export function useSheetPages() {
    const value = useContext(PagesContext);
    if (!value)
        throw new Error("useSheetPages() must be inside <SheetPages>.");
    return value.api;
}
/** The mark on a page while it turns: out of the flow, at the top of the pages. */
const TURNING_ATTR = "data-dl-turning";
/** Base UI's mark for a region whose gestures are its own. `"x"` keeps a downward drag for the sheet. */
const BASE_IGNORE_ATTR = "data-base-ui-swipe-ignore";
/** The family's curve (--dl-ease). */
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
/** How long after a drag a click is taken for its own end, and dropped. */
const DRAG_CLICK_MS = 80;
const shift = (to) => ({ transform: to === "0" ? "none" : `translateX(${to})` });
/** A page taken out of the flow for a turn, at the height it has now, so it keeps its scroll. */
function lift(page) {
    page.style.height = `${page.offsetHeight}px`;
    page.setAttribute(TURNING_ATTR, "");
}
/** Where focus goes on a page: the row that opened the page just left, else its title, else the panel. */
function focusTarget(page, opener, panel) {
    if (opener && opener.isConnected && page.contains(opener))
        return opener;
    const title = page.querySelector("[data-dl-page-title]");
    if (title)
        return title;
    return panel instanceof HTMLElement ? panel : null;
}
/**
 * The pages' DOM while they turn: which page is drawn, the animations in
 * hand, and the settle once they end. The stack itself is React's; this
 * writes only what a turn needs and takes it all off again at rest.
 */
class PageMotion {
    box;
    onRest;
    running = [];
    constructor(box, 
    /** Called once a turn has ended and the pages are at rest. */
    onRest) {
        this.box = box;
        this.onRest = onRest;
    }
    get el() {
        return this.box.current;
    }
    get busy() {
        return this.running.length > 0;
    }
    page(id) {
        const el = this.el;
        if (!el || id === undefined)
            return null;
        for (const child of el.children) {
            if (child instanceof HTMLElement && child.dataset.dlPage === id)
                return child;
        }
        return null;
    }
    /** Whether a turn is drawn at once: reduced motion, or no Web Animations to draw it with. */
    instant() {
        const el = this.el;
        return !el || reducesMotion() || typeof el.animate !== "function";
    }
    /** Puts the pages at rest on `id`: it alone drawn, in the flow, and every style a turn wrote gone. */
    settle(id) {
        const el = this.el;
        if (!el)
            return;
        for (const child of el.children) {
            if (!(child instanceof HTMLElement) || child.dataset.dlPage === undefined)
                continue;
            const on = child.dataset.dlPage === id;
            child.hidden = !on;
            child.inert = !on;
            child.removeAttribute(TURNING_ATTR);
            child.style.removeProperty("transform");
            child.style.removeProperty("height");
        }
        el.style.removeProperty("height");
        el.removeAttribute("data-dragging");
    }
    /** Cancels the turn in hand. The pages are left for the caller to settle. */
    stop() {
        const running = this.running;
        this.running = [];
        for (const animation of running)
            animation.cancel();
    }
    /** Runs one turn's animations, and settles on `id` once all of them end, if no other turn took over. */
    run(steps, ms, id) {
        const animations = steps.map(([el, from, to]) => el.animate([from, to], { duration: ms, easing: EASE }));
        this.running = animations;
        Promise.all(animations.map((animation) => animation.finished)).then(() => {
            if (this.running !== animations)
                return;
            this.running = [];
            this.settle(id);
            this.onRest();
        }, () => { });
    }
    /** Turns from page `was` to page `now`: 1 brings `now` in from the right, -1 takes `was` out to the right. */
    turn(was, now, direction) {
        const el = this.el;
        const from = this.page(was);
        const to = this.page(now);
        this.stop();
        if (!el || !from || !to || this.instant()) {
            this.settle(now);
            this.onRest();
            return;
        }
        // From the last turn's end, whatever was in hand.
        this.settle(was);
        const startHeight = el.offsetHeight;
        lift(from);
        from.inert = true;
        to.hidden = false;
        to.inert = false;
        const endHeight = el.offsetHeight;
        el.style.height = `${endHeight}px`;
        // Where each part ends, so nothing steps back between the last frame and the settle.
        from.style.transform = `translateX(${-direction * 100}%)`;
        this.run([
            [el, { height: `${startHeight}px` }, { height: `${endHeight}px` }],
            [from, shift("0"), shift(`${-direction * 100}%`)],
            [to, shift(`${direction * 100}%`), shift("0")],
        ], SHEET_PAGE_MS, now);
    }
    /** Takes two pages in hand for a drag: the one under comes out beside the one on show, both out of the flow. */
    grab(drag, now, below) {
        const el = this.el;
        this.stop();
        this.settle(now.dataset.dlPage);
        drag.here = el.offsetHeight;
        lift(now);
        below.hidden = false;
        drag.under = el.offsetHeight;
        lift(below);
        el.style.height = `${drag.here}px`;
        el.setAttribute("data-dragging", "");
        drag.width = el.offsetWidth;
    }
    /** Draws a drag where the finger has it. */
    follow(drag, now, below) {
        now.style.transform = `translateX(${drag.dx}px)`;
        below.style.transform = `translateX(${drag.dx - drag.width}px)`;
        this.el.style.height = `${sheetPageDragHeight({ dx: drag.dx, width: drag.width, from: drag.here, to: drag.under })}px`;
    }
    /** Finishes a drag from where the finger let go: back to the page under, or settled on the one on show. */
    release(drag, now, below, back) {
        const el = this.el;
        const id = (back ? below : now).dataset.dlPage;
        const height = back ? drag.under : drag.here;
        const steps = [
            [el, { height: `${el.offsetHeight}px` }, { height: `${height}px` }],
            [now, shift(`${drag.dx}px`), shift(back ? "100%" : "0")],
            [below, shift(`${drag.dx - drag.width}px`), shift(back ? "0" : "-100%")],
        ];
        el.style.height = `${height}px`;
        now.style.transform = back ? "translateX(100%)" : "none";
        below.style.transform = back ? "none" : "translateX(-100%)";
        now.inert = back;
        below.inert = !back;
        if (this.instant())
            this.settle(id);
        else
            this.run(steps, sheetPageSettleMs({ dx: drag.dx, width: drag.width, back }), id);
    }
}
/**
 * One history entry of the pages' own, where the sheet holds none: while
 * `held` is true. The back takes it and goes back a page, and a page still
 * over the root after that gets a fresh one (the effect reads each depth).
 */
function usePagesEntry(held, depth, goBack) {
    const entry = useRef(null);
    const mounted = useRef(false);
    const backRef = useRef(goBack);
    backRef.current = goBack;
    const onBack = useCallback(() => {
        entry.current = null;
        backRef.current();
    }, []);
    useEffect(() => {
        if (held && !entry.current)
            entry.current = pushBackEntry(onBack);
        if (held || !entry.current)
            return;
        const gone = entry.current;
        entry.current = null;
        gone.pop();
    }, [held, depth, onBack]);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            // Strict mode runs this and mounts again at once: only a real unmount lets the entry go.
            queueMicrotask(() => {
                if (mounted.current)
                    return;
                const gone = entry.current;
                entry.current = null;
                gone?.pop();
            });
        };
    }, []);
}
/** Whether a press may start a drag back: the main button of a mouse, or the first finger. */
const mayPress = (event) => event.isPrimary && (event.pointerType !== "mouse" || event.button === 0);
/**
 * The drag back from the sheet's left edge. `stack` is read at each
 * event, and `goBack` is a back the drag has already drawn.
 */
function useEdgeDrag(motion, stack, goBack) {
    const backRef = useRef(goBack);
    backRef.current = goBack;
    useEffect(() => {
        const el = motion.el;
        const win = el?.ownerDocument.defaultView;
        if (!el || !win)
            return;
        let drag = null;
        let droppedAt = Number.NEGATIVE_INFINITY;
        const pair = () => {
            const list = stack.current;
            const now = motion.page(list[list.length - 1]?.id);
            const below = motion.page(list[list.length - 2]?.id);
            return now && below ? { now, below } : null;
        };
        const own = (event) => (drag && event.pointerId === drag.id ? drag : null);
        const onDown = (event) => {
            if (drag || !mayPress(event))
                return;
            const left = el.getBoundingClientRect().left;
            const start = sheetPageEdgeStart({ depth: stack.current.length - 1, x: event.clientX, left });
            // A press at the edge is the pages' sideways and still the sheet's
            // downward: Base UI reads this mark as the press lands.
            el.toggleAttribute(BASE_IGNORE_ATTR, start);
            if (start)
                el.setAttribute(BASE_IGNORE_ATTR, "x");
            if (!start)
                return;
            const sample = { y: event.clientX, t: event.timeStamp };
            drag = { id: event.pointerId, x: event.clientX, y: event.clientY, on: false, dx: 0, width: 0, here: 0, under: 0, samples: [sample] };
        };
        /** Whether the press has become a drag back, taking the pages in hand as it does. */
        const engaged = (held, dx, dy) => {
            if (held.on)
                return true;
            const axis = sheetPageAxis(dx, dy);
            if (axis === "pending")
                return false;
            const pages = axis === "x" ? pair() : null;
            if (!pages) {
                drag = null;
                return false;
            }
            motion.grab(held, pages.now, pages.below);
            held.on = true;
            return true;
        };
        const onMove = (event) => {
            const held = own(event);
            if (!held)
                return;
            const dx = event.clientX - held.x;
            if (!engaged(held, dx, event.clientY - held.y))
                return;
            if (event.cancelable)
                event.preventDefault();
            held.dx = Math.max(0, Math.min(dx, held.width));
            held.samples.push({ y: event.clientX, t: event.timeStamp });
            if (held.samples.length > 8)
                held.samples.shift();
            const pages = pair();
            if (pages)
                motion.follow(held, pages.now, pages.below);
        };
        const onEnd = (event) => {
            const held = own(event);
            drag = held ? null : drag;
            const pages = held?.on ? pair() : null;
            if (!held || !pages)
                return;
            droppedAt = event.timeStamp;
            const velocity = sheetReleaseVelocity(held.samples, event.timeStamp);
            const back = event.type !== "pointercancel" && sheetPageGoesBack({ dx: held.dx, width: held.width, velocity });
            motion.release(held, pages.now, pages.below, back);
            if (back)
                backRef.current();
        };
        // A drag that ends over a button is no press on it.
        const onClick = (event) => {
            if (event.timeStamp - droppedAt > DRAG_CLICK_MS)
                return;
            droppedAt = Number.NEGATIVE_INFINITY;
            event.preventDefault();
            event.stopPropagation();
        };
        el.addEventListener("pointerdown", onDown, { capture: true, passive: true });
        el.addEventListener("click", onClick, true);
        win.addEventListener("pointermove", onMove, { capture: true, passive: false });
        win.addEventListener("pointerup", onEnd, true);
        win.addEventListener("pointercancel", onEnd, true);
        return () => {
            el.removeEventListener("pointerdown", onDown, true);
            el.removeEventListener("click", onClick, true);
            win.removeEventListener("pointermove", onMove, true);
            win.removeEventListener("pointerup", onEnd, true);
            win.removeEventListener("pointercancel", onEnd, true);
        };
    }, [motion, stack]);
}
/** What a push remembers as its opener: the one named, or whatever has focus in the pages' document. */
function openerOf(options, box) {
    if (options?.opener !== undefined)
        return options.opener;
    const active = box?.ownerDocument.activeElement;
    return active instanceof HTMLElement ? active : null;
}
/** Focus for the page now on show, where focus was in the sheet or had nowhere to be. */
function moveFocus(motion, change) {
    const el = motion.el;
    const page = motion.page(currentSheetPage(change.after)?.id);
    if (!el || !page)
        return;
    const active = el.ownerDocument.activeElement;
    const panel = el.closest(".dl-sheet") ?? el;
    if (active && active !== el.ownerDocument.body && !panel.contains(active))
        return;
    focusTarget(page, sheetPageReturn(change.before, change.after), panel)?.focus({ preventScroll: true });
}
/**
 * Turns the page for each change of stack, before anything is painted. A
 * drag's release has drawn its own turn, and one that landed at once has
 * no end to wait for, so the page it left goes now.
 */
function useTurns(stack, pending, motion, rest) {
    useLayoutEffect(() => {
        const change = pending.current;
        pending.current = null;
        const now = currentSheetPage(stack).id;
        if (!change) {
            motion.settle(now);
            return;
        }
        if (!change.handled)
            motion.turn(currentSheetPage(change.before).id, now, sheetPageTurn(change.before, change.after));
        else if (!motion.busy)
            rest();
        moveFocus(motion, change);
    }, [stack, pending, motion, rest]);
    useEffect(() => () => motion.stop(), [motion]);
}
/** Registers the pages with their sheet, which asks here first on Escape and on the back. */
function useHostBack(pages, stack, goBack) {
    useLayoutEffect(() => {
        const handle = {
            back() {
                if (stack.current.length < 2)
                    return false;
                goBack();
                return true;
            },
        };
        pages.current = handle;
        return () => {
            if (pages.current === handle)
                pages.current = null;
        };
    }, [pages, stack, goBack]);
}
/** The pages drawn: those on the stack, and those still turning out. */
function drawnPages(stack, leaving) {
    return new Set([...stack.map((entry) => entry.id), ...leaving]);
}
/**
 * The stack and the moves on it. Each change is kept in `pending` for the
 * turn that draws it, and a page taken off stays in `leaving` until its
 * turn out has ended (`rest`).
 */
function usePageStack(root, onChange, box) {
    const [stack, setStack] = useState(() => [{ id: root, opener: null }]);
    const [leaving, setLeaving] = useState([]);
    const stackRef = useRef(stack);
    const pending = useRef(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const commit = useCallback((after, handled = false) => {
        const before = stackRef.current;
        if (after === before)
            return;
        const kept = new Set(after.map((entry) => entry.id));
        const gone = before.map((entry) => entry.id).filter((id) => !kept.has(id));
        stackRef.current = after;
        pending.current = { before, after, handled };
        setStack(after);
        if (gone.length > 0)
            setLeaving((was) => [...new Set([...was, ...gone])]);
        onChangeRef.current?.(after.map((entry) => entry.id));
    }, []);
    const goBack = useCallback(() => commit(backSheetPage(stackRef.current)), [commit]);
    const dragBack = useCallback(() => commit(backSheetPage(stackRef.current), true), [commit]);
    const rest = useCallback(() => setLeaving([]), []);
    const api = useMemo(() => ({
        current: currentSheetPage(stack).id,
        depth: stack.length - 1,
        stack: stack.map((entry) => entry.id),
        push: (page, options) => commit(pushSheetPage(stackRef.current, page, openerOf(options, box.current))),
        back: goBack,
        popTo: (page) => commit(popToSheetPage(stackRef.current, page)),
    }), [stack, commit, goBack, box]);
    const drawn = useMemo(() => drawnPages(stack, leaving), [stack, leaving]);
    return { stack, stackRef, pending, api, drawn, goBack, dragBack, rest };
}
export function SheetPages({ root, onChange, systemBack = true, actionsRef, className, children }) {
    const host = useSheetPagesHost();
    const box = useRef(null);
    const { stack, stackRef, pending, api, drawn, goBack, dragBack, rest } = usePageStack(root, onChange, box);
    const [motion] = useState(() => new PageMotion(box, rest));
    const deep = api.depth > 0;
    useTurns(stack, pending, motion, rest);
    useImperativeHandle(actionsRef, () => api, [api]);
    useHostBack(host.pages, stackRef, goBack);
    usePagesEntry(systemBack && !host.systemBack && host.open && deep, api.depth, goBack);
    useEdgeDrag(motion, stackRef, dragBack);
    const value = useMemo(() => ({ api, root, drawn }), [api, root, drawn]);
    return (_jsx(PagesContext.Provider, { value: value, children: _jsx("div", { ref: box, "data-slot": "sheet-pages", "data-deep": deep ? "" : undefined, className: cx("dl-sheet-pages", className), children: children }) }));
}
/**
 * One page of the stack. The root's is drawn from the start, and any other
 * while it is on the stack or turning out. It holds what the app puts in
 * it, under its title: a `<SheetBody>` to scroll, a `<SheetFooter>`.
 */
export function SheetPage({ page, title, backLabel = "Back", className, children, ...props }) {
    const value = useContext(PagesContext);
    if (!value)
        throw new Error("<SheetPage> must be inside <SheetPages>.");
    const titleId = useId();
    if (!value.drawn.has(page))
        return null;
    const isRoot = page === value.root;
    return (_jsxs("section", { "data-slot": "sheet-page", "data-dl-page": page, "aria-labelledby": title !== undefined ? titleId : undefined, ...props, className: cx("dl-sheet-page", className), children: [title !== undefined ? (_jsxs("div", { className: "dl-sheet-page-top", children: [isRoot ? null : (_jsx("button", { type: "button", className: "dl-sheet-page-back", "aria-label": backLabel, onClick: () => value.api.back(), children: _jsx(ChevronLeftGlyph, { width: 20, height: 20 }) })), _jsx("h3", { id: titleId, className: "dl-sheet-page-title", tabIndex: -1, "data-dl-page-title": "", children: title })] })) : null, children] }));
}
//# sourceMappingURL=sheet-pages.js.map