// This function also runs inside sandboxed srcdoc frames. Keep it self-contained.
export function installScrollbars() {
    const controller = new AbortController();
    const capture = { capture: true, signal: controller.signal };
    const passive = { ...capture, passive: true };
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    // A narrow message frame on desktop still belongs to a desktop.
    const mobile = window.matchMedia?.(window === window.top ? "(max-width: 767px), (pointer: coarse)" : "(pointer: coarse)");
    const style = document.createElement("style");
    style.textContent = `
    @media screen {
      :root, :root * { scrollbar-width: none !important; }
      :root::-webkit-scrollbar, :root *::-webkit-scrollbar { display: none !important; }
    }
  `;
    document.head.append(style);
    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.setAttribute("data-dl-scrollbars", "");
    layer.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;contain:strict";
    const shadow = layer.attachShadow({ mode: "open" });
    const thumbs = [document.createElement("div"), document.createElement("div")];
    for (const thumb of thumbs) {
        thumb.style.cssText = "position:absolute;pointer-events:none;background:#454545;border-radius:999px";
        shadow.append(thumb);
    }
    let active = null;
    let drag = null;
    let hover = null;
    let overTrack = false;
    let frame = 0;
    let timer = 0;
    let remove = 0;
    let clickId;
    // Keep the element in place so editors, virtual lists and portals retain their scroll owner.
    function measure(el) {
        if (!el.isConnected || el.matches('[data-slot="scroll-area-viewport"]'))
            return [];
        const page = el === document.scrollingElement;
        const w = el.clientWidth;
        const h = el.clientHeight;
        const dx = el.scrollWidth - w;
        const dy = el.scrollHeight - h;
        if (!w || !h || (dx <= 0 && dy <= 0))
            return [];
        const css = getComputedStyle(el);
        const scrollable = (value) => /^(auto|scroll|overlay)$/.test(value) || (page && value === "visible");
        const x = dx > 0 && scrollable(css.overflowX);
        const y = dy > 0 && scrollable(css.overflowY);
        if (!x && !y)
            return [];
        const box = el.getBoundingClientRect();
        const sx = page ? 1 : box.width / el.offsetWidth;
        const sy = page ? 1 : box.height / el.offsetHeight;
        const left = page ? 0 : box.left + el.clientLeft * sx;
        const top = page ? 0 : box.top + el.clientTop * sy;
        const right = left + w * sx;
        const bottom = top + h * sy;
        const rtl = css.direction === "rtl";
        let yTop = top;
        if (y && typeof document.elementFromPoint === "function") {
            // Never paint or intercept over an overlaying or sticky header at the top edge.
            const probeX = rtl ? left + 5 : right - 5;
            const maxCover = (bottom - top) * 0.5;
            for (let i = 0; i < 4; i++) {
                const cover = document.elementFromPoint(probeX, yTop + 1);
                if (!(cover instanceof HTMLElement))
                    break;
                let header = null;
                if (!el.contains(cover)) {
                    let cur = cover;
                    while (cur && cur !== document.body && cur.parentElement && !cur.parentElement.contains(el)) {
                        cur = cur.parentElement;
                    }
                    if (cur && cur !== document.body && !cur.contains(el))
                        header = cur;
                }
                else if (cover !== el) {
                    let cur = cover;
                    while (cur && cur !== el) {
                        if (getComputedStyle(cur).position === "sticky") {
                            header = cur;
                            break;
                        }
                        cur = cur.parentElement;
                    }
                }
                if (!header)
                    break;
                const rect = header.getBoundingClientRect();
                if (rect.top > yTop + 4 || rect.bottom <= yTop || rect.bottom - top > maxCover)
                    break;
                yTop = rect.bottom;
            }
        }
        const bars = [];
        function add(horizontal, start, end, edge, range, extent, offset, reversed) {
            const length = end - start;
            if (length < 8)
                return;
            const size = Math.min(length - 1, Math.max(16, length * extent / (extent + range)));
            const ratio = Math.max(0, Math.min(1, reversed ? 1 + offset / range : offset / range));
            bars.push({ el, horizontal, start, end, edge, range, size, reversed, position: start + ratio * (length - size) });
        }
        if (y)
            add(false, yTop + 1, bottom - (x ? 11 : 1), rtl ? left : right - 10, dy, h, el.scrollTop, css.flexDirection === "column-reverse");
        if (x)
            add(true, left + (y && rtl ? 11 : 1), right - (y && !rtl ? 11 : 1), bottom - 10, dx, w, el.scrollLeft, rtl);
        return bars;
    }
    function hit(point) {
        let el = document.elementFromPoint(point.x, point.y);
        while (el) {
            if (el instanceof HTMLElement && (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)) {
                for (const bar of measure(el)) {
                    const along = bar.horizontal ? point.x : point.y;
                    const across = bar.horizontal ? point.y : point.x;
                    if (along >= bar.start && along <= bar.end && across >= bar.edge && across < bar.edge + 10)
                        return bar;
                }
            }
            el = el.parentElement;
        }
    }
    function hide() {
        active = null;
        overTrack = false;
        clearTimeout(timer);
        clearTimeout(remove);
        layer.remove();
    }
    function paint(el) {
        const bars = measure(el);
        if (!bars.length)
            return hide();
        const parent = el.closest(":is(dialog:modal, :popover-open)") ?? document.body;
        if (layer.parentElement !== parent)
            parent.append(layer);
        // Bars are measured in screen pixels, but the layer paints inside its parent,
        // so a CSS zoom on an ancestor (a frame zooming its own root) would scale every
        // thumb a second time. Cancel it so the layer draws at the screen's scale.
        const zoom = parent.currentCSSZoom ?? 1;
        layer.style.zoom = zoom > 0 && zoom !== 1 ? String(1 / zoom) : "";
        const thickness = mobile?.matches ? 3 : 7;
        const inset = Math.ceil((10 - thickness) / 2);
        for (const [i, thumb] of thumbs.entries()) {
            const bar = bars[i];
            thumb.hidden = !bar;
            if (!bar)
                continue;
            const { horizontal, position, edge, size } = bar;
            thumb.style.width = horizontal ? size + "px" : thickness + "px";
            thumb.style.height = horizontal ? thickness + "px" : size + "px";
            thumb.style.transform = horizontal
                ? `translate(${position}px,${edge + inset}px)`
                : `translate(${edge + inset}px,${position}px)`;
        }
    }
    function reveal(el) {
        clearTimeout(timer);
        clearTimeout(remove);
        active = el;
        layer.style.transition = "none";
        layer.style.opacity = "1";
        paint(el);
        timer = window.setTimeout(function fade() {
            if (drag)
                return;
            if (active && hover && hit(hover)?.el === active) {
                overTrack = true;
                timer = window.setTimeout(fade, 600);
                return;
            }
            overTrack = false;
            layer.style.transition = reduced?.matches ? "none" : "opacity 160ms ease";
            layer.style.opacity = "0";
            remove = window.setTimeout(hide, 160);
        }, 600);
    }
    function move(point) {
        if (!drag)
            return;
        const { bar, grab } = drag;
        const distance = (bar.horizontal ? point.x : point.y) - bar.start - grab;
        const fraction = Math.max(0, Math.min(1, distance / (bar.end - bar.start - bar.size)));
        const offset = (fraction - Number(bar.reversed)) * bar.range;
        bar.el.scrollTo({ [bar.horizontal ? "left" : "top"]: offset, behavior: "instant" });
        reveal(bar.el);
    }
    function finish() {
        if (drag) {
            const { bar, snap } = drag;
            drag = null;
            bar.el.style.scrollSnapType = snap;
            reveal(bar.el);
        }
    }
    window.addEventListener("pointerdown", (event) => {
        clickId = undefined;
        if (drag || event.pointerType === "touch" || event.button !== 0 || !event.isPrimary)
            return;
        // Hit-test on the press itself, even if no hover or scroll event preceded it.
        const bar = hit(event);
        if (!bar)
            return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const grab = (bar.horizontal ? event.x : event.y) - bar.position;
        drag = { bar, id: event.pointerId, grab: grab >= 0 && grab <= bar.size ? grab : bar.size / 2, snap: bar.el.style.scrollSnapType };
        bar.el.style.scrollSnapType = "none";
        bar.el.setPointerCapture(event.pointerId);
        clickId = event.pointerId;
        move(event);
    }, capture);
    window.addEventListener("pointermove", (event) => {
        if (event.pointerType === "touch")
            return;
        hover = { x: event.x, y: event.y };
        if (drag) {
            if (drag.id === event.pointerId) {
                event.stopImmediatePropagation();
                move(event);
            }
            return;
        }
        if (frame || event.buttons)
            return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            const bar = hover && hit(hover);
            if (bar) {
                overTrack = true;
                reveal(bar.el);
            }
            else if (overTrack && active) {
                overTrack = false;
                reveal(active);
            }
        });
    }, passive);
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
        window.addEventListener(name, (event) => {
            if (drag?.id !== event.pointerId)
                return;
            event.stopImmediatePropagation();
            finish();
        }, capture);
    }
    window.addEventListener("click", (event) => {
        if (clickId === undefined || event.detail === 0 || ("pointerId" in event && event.pointerId !== clickId))
            return;
        clickId = undefined;
        event.stopImmediatePropagation();
        event.preventDefault();
    }, capture);
    window.addEventListener("scroll", (event) => {
        const el = event.target === document ? document.scrollingElement : event.target;
        if (drag || !(el instanceof HTMLElement) || !document.body)
            return;
        if (el.matches('[data-slot="scroll-area-viewport"]'))
            hide();
        else
            reveal(el);
    }, passive);
    window.addEventListener("pointerout", (event) => {
        if (event.relatedTarget === null) {
            hover = null;
            if (active)
                reveal(active);
        }
    }, passive);
    window.addEventListener("blur", () => { hover = null; finish(); hide(); }, { signal: controller.signal });
    window.addEventListener("resize", () => { finish(); hide(); }, passive);
    return () => {
        controller.abort();
        cancelAnimationFrame(frame);
        finish();
        hide();
        style.remove();
    };
}
//# sourceMappingURL=scrollbars.js.map