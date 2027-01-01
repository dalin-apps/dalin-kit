"use client";
/**
 * Rows that slide into place after a list changes (0.41), from T3 Code's
 * Sidebar.motion. After a change, each row that moved slides from where it
 * was over 150ms, travelling 40px at most, and a removed row is cloned and
 * faded where it stood. Nothing animates offscreen or under reduced motion.
 *
 * For notes' sidebar only: the owner limited row travel to that list
 * (T3 Code page, 2027-01-01, "Notes sidebar only"), since drive's
 * 2026-11-25 pick says rows don't travel after a move.
 *
 * It composes with `createShiftGuard`: a slide moves a row with a
 * transform, which leaves `offsetTop` alone, and a fading clone takes no
 * presses. Call the guard's `update` and this one's after the same commit.
 */
import { useLayoutEffect, useRef } from "react";
import { reducesMotion } from "./motion.js";
export const LIST_MOTION_MS = 150;
/** The farthest a row slides: a row that jumped further starts 40px away. */
export const LIST_MOTION_MAX_PX = 40;
/** The clone of a removed row carries this attribute, and the list's own readers skip it. */
export const LIST_MOTION_CLONE_ATTR = "data-list-motion-clone";
/** How far past the viewport a row still counts as on screen. */
const OVERSCAN_PX = 100;
/** How far a row that moved from `from` to `to` starts from its new place: the move, capped at 40px either way. */
export function slideOffset(from, to, max = LIST_MOTION_MAX_PX) {
    const delta = from - to;
    return Math.max(-max, Math.min(max, delta));
}
/** The nearest ancestor that scrolls, or null for the window. */
function scrollerOf(list) {
    for (let node = list.parentElement; node; node = node.parentElement) {
        const { overflowY } = getComputedStyle(node);
        if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight)
            return node;
    }
    return null;
}
/**
 * Watches `list`'s direct children. Call `update()` after every commit that
 * can move rows; `update({ animate: false })` records places without
 * moving anything (a resize, a page switch). The list must be positioned,
 * so every child's `offsetTop` shares its origin.
 */
export function createListMotion(list) {
    const view = list.ownerDocument.defaultView;
    let places = new Map();
    const rows = () => [...list.children].filter((n) => n instanceof HTMLElement && !n.hasAttribute(LIST_MOTION_CLONE_ATTR));
    const read = () => new Map(rows().map((row) => [row, { top: row.offsetTop, left: row.offsetLeft, width: row.offsetWidth, height: row.offsetHeight }]));
    const visible = () => {
        const box = (scrollerOf(list) ?? list.ownerDocument.documentElement).getBoundingClientRect();
        const height = view?.innerHeight ?? box.bottom;
        const listTop = list.getBoundingClientRect().top;
        const top = Math.max(box.top, 0) - OVERSCAN_PX;
        const bottom = Math.min(box.bottom || height, height) + OVERSCAN_PX;
        return (place) => listTop + place.top + place.height > top && listTop + place.top < bottom;
    };
    const slide = (row, offset) => {
        row.animate?.([{ transform: `translateY(${offset}px)` }, { transform: "translateY(0)" }], { duration: LIST_MOTION_MS, easing: "ease-out" });
    };
    const fadeOut = (row, place) => {
        const clone = row.cloneNode(true);
        for (const el of [clone, ...clone.querySelectorAll("[id]")])
            el.removeAttribute("id");
        clone.setAttribute(LIST_MOTION_CLONE_ATTR, "");
        clone.setAttribute("aria-hidden", "true");
        clone.inert = true;
        Object.assign(clone.style, {
            position: "absolute",
            top: `${place.top}px`,
            left: `${place.left}px`,
            width: `${place.width}px`,
            height: `${place.height}px`,
            margin: "0",
            boxSizing: "border-box",
            pointerEvents: "none",
            transition: "none",
        });
        list.append(clone);
        const animation = clone.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: LIST_MOTION_MS, easing: "ease-out" });
        if (animation)
            animation.addEventListener("finish", () => clone.remove(), { once: true });
        else
            clone.remove();
    };
    return {
        update({ animate = true } = {}) {
            const next = read();
            const previous = places;
            places = next;
            // A hidden list reads every place as 0, so its first pass once shown would move every row.
            if (!animate || reducesMotion() || list.getClientRects().length === 0 || previous.size === 0)
                return;
            const onScreen = visible();
            for (const [row, place] of next) {
                const before = previous.get(row);
                if (!before || Math.abs(before.top - place.top) < 0.5)
                    continue;
                if (onScreen(place) || onScreen(before))
                    slide(row, slideOffset(before.top, place.top));
            }
            for (const [row, place] of previous) {
                if (!next.has(row) && !row.isConnected && onScreen(place))
                    fadeOut(row, place);
            }
        },
        dispose() {
            for (const clone of list.querySelectorAll(`[${LIST_MOTION_CLONE_ATTR}]`))
                clone.remove();
            places = new Map();
        },
    };
}
/** `createListMotion` for a React list: updates after every commit, and disposes with the list. */
export function useListMotion(list) {
    const motion = useRef(null);
    useLayoutEffect(() => {
        if (motion.current?.node !== list.current) {
            motion.current?.value.dispose();
            motion.current = list.current ? { node: list.current, value: createListMotion(list.current) } : null;
            motion.current?.value.update({ animate: false });
            return;
        }
        motion.current?.value.update();
    });
    useLayoutEffect(() => () => {
        motion.current?.value.dispose();
        motion.current = null;
    }, []);
}
//# sourceMappingURL=list-motion.js.map