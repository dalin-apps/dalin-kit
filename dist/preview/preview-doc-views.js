"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, File as FileIcon, FileText, Folder, Image as ImageIcon, Pencil, ZoomIn, ZoomOut, } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { formatBytes, formatDateTime, MidName } from "./format.js";
import { previewKind } from "./preview-kind.js";
import { previewClient } from "./preview-client.js";
import { archiveChildren, PAGE_ROWS, } from "./preview-data.js";
import { PreviewSelectionBar } from "./preview-selection-bar.js";
import { PasswordPrompt } from "./preview-password.js";
import { FIT, STAGE_KEY_STEP, STAGE_MAX_ZOOM, fittedSize, panBy, stageKey, toggleZoom, wheelScale, zoomAround, zoomLabel, } from "./image-stage.js";
import { MarkupBar, MarkupLayer, useMarkup } from "./image-markup-view.js";
const FALLBACK_IMAGE_RE = /\.(hei[cf]|tiff?)$/i;
function useImageFallback(url, name, onFail) {
    const [src, setSrc] = useState(url);
    const [decoding, setDecoding] = useState(false);
    const triedRef = useRef(false);
    const decodedUrl = useRef(null);
    const workerRef = useRef(null);
    useEffect(() => {
        setSrc(url);
        setDecoding(false);
        triedRef.current = false;
        return () => {
            workerRef.current?.close();
            workerRef.current = null;
            if (decodedUrl.current) {
                URL.revokeObjectURL(decodedUrl.current);
                decodedUrl.current = null;
            }
        };
    }, [url]);
    const handleError = () => {
        if (triedRef.current || !FALLBACK_IMAGE_RE.test(name)) {
            onFail(true);
            return;
        }
        triedRef.current = true;
        setDecoding(true);
        const client = previewClient((msg) => {
            if (msg.type === "result" && msg.value instanceof Blob) {
                if (decodedUrl.current)
                    URL.revokeObjectURL(decodedUrl.current);
                const next = URL.createObjectURL(msg.value);
                decodedUrl.current = next;
                setSrc(next);
                setDecoding(false);
            }
            else if (msg.type === "error") {
                setDecoding(false);
                onFail(msg.message);
            }
            else {
                return;
            }
            client.close();
            if (workerRef.current === client)
                workerRef.current = null;
        });
        workerRef.current = client;
        client.send({ op: "image", url, name });
    };
    return { src, decoding, handleError };
}
/** Whether a stage had focus last: a new picture in a set takes it back. */
let stageHadFocus = false;
/**
 * The stage's zoom and pan (0.35): the point under the pointer stays put,
 * pinch and Ctrl+wheel go to 8x, a click toggles the fit and 2x, a drag
 * pans once zoomed, and + - 0 Enter Space and the arrows work from the
 * keys. The view goes back to the fit for each new picture.
 */
function useImageStage(resetKey, onStep, lockedRef) {
    const stageRef = useRef(null);
    const [view, setView] = useState(FIT);
    const [natural, setNatural] = useState({ width: 0, height: 0 });
    const viewRef = useRef(view);
    viewRef.current = view;
    const drag = useRef(null);
    const pinch = useRef(null);
    const touches = useRef(new Map());
    const suppressClick = useRef(false);
    useEffect(() => setView(FIT), [resetKey]);
    // Stepping through a set draws a new stage. If the last one had focus,
    // this one takes it, so the arrows keep working.
    useEffect(() => {
        const el = stageRef.current;
        if (el && stageHadFocus && (!document.activeElement || document.activeElement === document.body))
            el.focus({ preventScroll: true });
    }, []);
    const measure = () => {
        // The picture's own box: the stage inside its padding. A transform
        // leaves clientWidth alone.
        const el = stageRef.current?.querySelector("img") ?? stageRef.current;
        const stage = { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
        return { stage, fitted: fittedSize(natural, stage) };
    };
    /** A client point, from the stage's centre. */
    const fromCentre = (clientX, clientY) => {
        const box = stageRef.current?.getBoundingClientRect();
        if (!box)
            return { x: 0, y: 0 };
        return { x: clientX - (box.left + box.width / 2), y: clientY - (box.top + box.height / 2) };
    };
    const zoomTo = (scale, point) => {
        const { stage, fitted } = measure();
        setView((prev) => zoomAround(prev, scale, fitted, stage, point));
    };
    // Ctrl+wheel and a trackpad pinch, which arrives as one. React's wheel
    // handler is passive and can't keep the browser from zooming the page.
    useEffect(() => {
        const el = stageRef.current;
        if (!el)
            return;
        const onWheel = (event) => {
            if (!(event.ctrlKey || event.metaKey) || event.deltaY === 0)
                return;
            event.preventDefault();
            if (lockedRef.current)
                return;
            const { stage, fitted } = measure();
            const point = fromCentre(event.clientX, event.clientY);
            setView((prev) => zoomAround(prev, wheelScale(prev.scale, event.deltaY, event.deltaMode, el.clientHeight), fitted, stage, point));
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    });
    const onPointerDown = (event) => {
        suppressClick.current = false;
        if (lockedRef.current)
            return;
        if (event.pointerType === "touch") {
            touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (touches.current.size === 2) {
                const [a, b] = [...touches.current.values()];
                pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: fromCentre((a.x + b.x) / 2, (a.y + b.y) / 2), view: viewRef.current };
                drag.current = null;
                return;
            }
        }
        if (viewRef.current.scale <= 1 || (event.pointerType === "mouse" && event.button !== 0))
            return;
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event) => {
        if (lockedRef.current)
            return;
        if (event.pointerType === "touch")
            touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const { stage, fitted } = measure();
        if (pinch.current && touches.current.size === 2) {
            const [a, b] = [...touches.current.values()];
            const start = pinch.current;
            const mid = fromCentre((a.x + b.x) / 2, (a.y + b.y) / 2);
            const zoomed = zoomAround(start.view, (start.view.scale * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(1, start.dist), fitted, stage, start.mid);
            setView(panBy(zoomed, mid.x - start.mid.x, mid.y - start.mid.y, fitted, stage));
            suppressClick.current = true;
            return;
        }
        const held = drag.current;
        if (!held || held.id !== event.pointerId)
            return;
        const dx = event.clientX - held.x;
        const dy = event.clientY - held.y;
        if (!held.moved && Math.hypot(dx, dy) < 3)
            return;
        held.moved = true;
        suppressClick.current = true;
        held.x = event.clientX;
        held.y = event.clientY;
        setView((prev) => panBy(prev, dx, dy, fitted, stage));
    };
    const onPointerEnd = (event) => {
        touches.current.delete(event.pointerId);
        if (touches.current.size < 2)
            pinch.current = null;
        if (drag.current?.id === event.pointerId)
            drag.current = null;
    };
    const onClick = (event) => {
        // A drag or a pinch ends in a click, which must not zoom.
        if (lockedRef.current || suppressClick.current || event.detail > 1)
            return;
        const { stage, fitted } = measure();
        const point = fromCentre(event.clientX, event.clientY);
        setView((prev) => toggleZoom(prev, fitted, stage, point));
    };
    const onKeyDown = (event) => {
        if (lockedRef.current || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented)
            return;
        const { stage, fitted } = measure();
        const result = stageKey(event.key, viewRef.current, fitted, stage);
        if (!result)
            return;
        event.preventDefault();
        if ("step" in result)
            onStep(result.step);
        else if (!(event.repeat && (event.key === "Enter" || event.key === " ")))
            setView(result.view);
    };
    return {
        stageRef,
        view,
        dragging: drag.current?.moved ?? false,
        natural,
        setNatural,
        fit: () => setView(FIT),
        zoomIn: () => zoomTo(viewRef.current.scale * STAGE_KEY_STEP),
        zoomOut: () => zoomTo(viewRef.current.scale / STAGE_KEY_STEP),
        toggle: () => {
            const { stage, fitted } = measure();
            setView((prev) => toggleZoom(prev, fitted, stage));
        },
        handlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp: onPointerEnd,
            onPointerCancel: onPointerEnd,
            onClick,
            onKeyDown,
            onFocus: () => (stageHadFocus = true),
            onBlur: () => (stageHadFocus = false),
        },
    };
}
/** The zoom bar: the pager for a set, zoom out, the fit or the zoom, zoom in, and Mark up when the app takes a copy. */
function ZoomBar({ view, stage, set, step, onMarkUp, }) {
    const zoomed = view.scale > 1;
    const count = set?.items.length ?? 0;
    return (_jsxs(_Fragment, { children: [set && count > 1 ? (_jsxs("span", { className: "mv-doc-pager", children: [_jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Previous image", onClick: () => step(-1), disabled: set.index <= 0, children: _jsx(ChevronLeft, { "aria-hidden": true }) }), _jsxs("span", { className: "mv-doc-pager-label", children: [set.index + 1, " of ", count] }), _jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Next image", onClick: () => step(1), disabled: set.index >= count - 1, children: _jsx(ChevronRight, { "aria-hidden": true }) })] })) : null, _jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Zoom out", onClick: stage.zoomOut, disabled: !zoomed, children: _jsx(ZoomOut, { "aria-hidden": true }) }), _jsx("button", { type: "button", className: "mv-doc-btn mv-doc-btn--label", "aria-label": zoomed ? "Fit to window" : "Zoom to 200%", onClick: stage.toggle, children: zoomLabel(view) }), _jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Zoom in", onClick: stage.zoomIn, disabled: view.scale >= STAGE_MAX_ZOOM, children: _jsx(ZoomIn, { "aria-hidden": true }) }), onMarkUp ? (_jsxs(_Fragment, { children: [_jsx("span", { className: "mv-doc-sep", "aria-hidden": true }), _jsxs("button", { type: "button", className: "mv-doc-btn mv-doc-btn--fill mv-doc-btn--label", onClick: onMarkUp, children: [_jsx(Pencil, { "aria-hidden": true }), "Mark up"] })] })) : null] }));
}
/**
 * The image preview: a stage that zooms where you point, with the lazy
 * worker decode for HEIC and TIFF when the browser can't draw one. With a
 * `set`, the side arrows and the pager step through its pictures. With
 * `onMarkupDone`, Mark up swaps the bar for the markup tools.
 */
export function ImageDoc({ url, name, onFail, set, onMarkupDone, onMarkingChange, }) {
    const { src, decoding, handleError } = useImageFallback(url, name, onFail);
    const imageRef = useRef(null);
    const count = set?.items.length ?? 0;
    // While marking up, the stage holds still: no zoom, no pan, no steps.
    const locked = useRef(false);
    const step = (dir) => {
        if (!set || count < 2 || locked.current)
            return;
        const next = set.index + dir;
        if (next >= 0 && next < count)
            set.onIndexChange(next);
    };
    const stage = useImageStage(url, step, locked);
    const markup = useMarkup({
        src,
        name,
        natural: stage.natural,
        imageRef,
        stageRef: stage.stageRef,
        onDone: onMarkupDone,
        onMarkingChange,
    });
    locked.current = markup.marking;
    const { view } = stage;
    const canMark = Boolean(onMarkupDone) && !decoding && stage.natural.width > 0;
    return (_jsxs("div", { className: "mv-doc mv-doc--image", "data-marking": markup.marking ? "" : undefined, onKeyDown: markup.onKeyDown, children: [_jsx("div", { className: "mv-doc-bar", role: "toolbar", "aria-label": markup.marking ? "Markup" : "Image zoom", children: markup.marking ? (_jsx(MarkupBar, { markup: markup })) : (_jsx(ZoomBar, { view: view, stage: stage, set: set, step: step, onMarkUp: canMark
                        ? () => {
                            // Markup draws on the fitted picture, so it starts at the fit.
                            stage.fit();
                            markup.start();
                        }
                        : undefined })) }), _jsx(ImageStage, { stage: stage, markup: markup, name: name, src: src, decoding: decoding, onError: handleError, imageRef: imageRef })] }));
}
const STAGE_HINT = {
    zoom: "Click to zoom in or back to fit. Pinch or Ctrl+scroll to zoom, drag to pan. Plus and minus zoom, 0 fits.",
    markup: "Draw with the pointer. D, A, T and E pick a tool, Enter keeps a marked copy, Escape leaves without one.",
};
/** The stage: the picture, moved and scaled by the view, and the ink layer over it while marking. */
function ImageStage({ stage, markup, name, src, decoding, onError, imageRef, }) {
    const { view } = stage;
    const zoomed = view.scale > 1;
    const mode = markup.marking ? "markup" : "zoom";
    return (_jsx("div", { ref: stage.stageRef, className: "mv-img-stage", role: "region", tabIndex: 0, "aria-label": `${name}, ${markup.marking ? "marking up" : "zoomable image"}`, "aria-description": STAGE_HINT[mode], "data-zoomed": zoomed ? "" : undefined, "data-dragging": stage.dragging ? "" : undefined, ...stage.handlers, children: decoding ? (_jsx("div", { className: "mv-doc-note", children: "Decoding image\u2026" })) : (_jsxs(_Fragment, { children: [_jsx("img", { ref: imageRef, className: "mv-doc-img", src: src, alt: name, draggable: false, onError: onError, onLoad: (event) => stage.setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight }), style: zoomed ? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` } : undefined }), markup.marking ? _jsx(MarkupLayer, { markup: markup, natural: stage.natural, imageRef: imageRef }) : null] })) }));
}
function formatTextMeta(kind, isMarkdownView, page) {
    const parts = [];
    if (kind === "csv") {
        const rowWord = page.count === 1 ? "row" : "rows";
        const colWord = page.columns === 1 ? "column" : "columns";
        parts.push(`${page.count.toLocaleString()} ${rowWord} · ${page.columns.toLocaleString()} ${colWord}`);
    }
    else if (isMarkdownView) {
        parts.push("Markdown");
    }
    else {
        parts.push(`${page.count.toLocaleString()} ${page.count === 1 ? "line" : "lines"}`);
    }
    if (page.loading)
        parts.push("Loading…");
    if (page.cut)
        parts.push(isMarkdownView ? "Showing the first 1 MB" : "Showing the first 16 MB");
    return parts.join(" · ");
}
function TextDocBody({ kind, isMarkdownView, page, }) {
    if (isMarkdownView) {
        return (_jsx("article", { className: "mv-doc-md", children: _jsx(ReactMarkdown, { remarkPlugins: [remarkGfm], children: page.markdown ?? "" }) }));
    }
    if (kind === "csv") {
        return _jsx(CsvTable, { rows: page.rows, start: page.start, columns: page.columns });
    }
    return (_jsx("pre", { className: "mv-doc-text mv-doc-lines", children: page.lines.map((line, i) => (_jsxs("span", { className: "mv-doc-line", children: [_jsx("span", { className: "mv-doc-lineno", "aria-hidden": true, children: page.start + i + 1 }), _jsx("span", { className: "mv-doc-linetxt", children: line })] }, page.start + i))) }));
}
/**
 * Worker-backed large text, CSV/TSV, and Markdown preview.
 * Streams the first 16 KiB for instant paint, pages long files in 160-row
 * windows, and mounts a clip-aware SelectionToolbar for copying quotes.
 */
export function TextCsvMarkdownDoc({ kind, url, name, onFail, }) {
    const [page, setPage] = useState(null);
    const [sourceMode, setSourceMode] = useState(kind !== "markdown");
    const clientRef = useRef(null);
    const contentRef = useRef(null);
    useEffect(() => {
        setPage(null);
        setSourceMode(kind !== "markdown");
        const client = previewClient((msg) => {
            if (msg.type === "text")
                setPage(msg.page);
            else if (msg.type === "error")
                onFail(msg.message);
        });
        clientRef.current = client;
        client.send({ op: "text", url, name });
        return () => {
            client.close();
            if (clientRef.current === client)
                clientRef.current = null;
        };
    }, [kind, url, name, onFail]);
    const goPage = (nextStart) => {
        clientRef.current?.send({ op: "page", start: Math.max(0, nextStart) });
        contentRef.current?.scrollTo({ top: 0 });
    };
    if (!page)
        return _jsx("div", { className: "mv-doc-note", children: "Loading\u2026" });
    const isMarkdownView = kind === "markdown" && !sourceMode;
    const totalPages = Math.max(1, Math.ceil(page.count / PAGE_ROWS));
    const currentPage = Math.floor(page.start / PAGE_ROWS) + 1;
    const rangeEnd = Math.min(page.count, page.start + PAGE_ROWS);
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [_jsx("span", { className: "mv-doc-meta", children: formatTextMeta(kind, isMarkdownView, page) }), _jsxs("div", { className: "mv-doc-bar-end", children: [kind === "markdown" && (_jsx("button", { type: "button", className: sourceMode ? "mv-doc-btn mv-doc-btn--label is-active" : "mv-doc-btn mv-doc-btn--label", "aria-pressed": sourceMode, onClick: () => setSourceMode((v) => !v), children: "Source" })), !isMarkdownView && totalPages > 1 && (_jsx(PageControls, { label: `${(page.start + 1).toLocaleString()}-${rangeEnd.toLocaleString()}`, canPrev: page.start > 0, canNext: page.start + PAGE_ROWS < page.count, onPrev: () => goPage(page.start - PAGE_ROWS), onNext: () => goPage(page.start + PAGE_ROWS), pageHint: `Page ${currentPage} of ${totalPages}` }))] })] }), _jsxs("div", { className: "mv-doc-scroll", ref: contentRef, children: [_jsx(TextDocBody, { kind: kind, isMarkdownView: isMarkdownView, page: page }), page.cut && (_jsx("div", { className: "mv-doc-note mv-doc-note--end", children: isMarkdownView ? "Showing the first 1 MB" : "Showing the first 16 MB" }))] }), _jsx(PreviewSelectionBar, { containerRef: contentRef })] }));
}
function CsvTable({ rows, start, columns }) {
    const header = start === 0 && rows.length > 0 ? rows[0] : null;
    const body = header ? rows.slice(1) : rows;
    const colCount = Math.max(columns, header?.length ?? 0);
    return (_jsxs("table", { className: "mv-doc-table", children: [header && (_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: "mv-doc-rn", "aria-label": "Row" }), Array.from({ length: colCount }, (_, c) => (_jsx("th", { children: header[c] ?? "" }, c)))] }) })), _jsx("tbody", { children: body.map((row, r) => (_jsxs("tr", { children: [_jsx("td", { className: "mv-doc-rn", children: start + (header ? r + 2 : r + 1) }), Array.from({ length: colCount }, (_, c) => (_jsx("td", { children: row[c] ?? "" }, c)))] }, start + r))) })] }));
}
export function PageControls({ label, canPrev, canNext, onPrev, onNext, pageHint, }) {
    return (_jsxs("span", { className: "mv-doc-pager", title: pageHint, children: [_jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Previous page", disabled: !canPrev, onClick: onPrev, children: _jsx(ChevronLeft, { "aria-hidden": true }) }), _jsx("span", { className: "mv-doc-pager-label", children: label }), _jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Next page", disabled: !canNext, onClick: onNext, children: _jsx(ChevronRight, { "aria-hidden": true }) })] }));
}
/**
 * The worker round for an Office file (0.36): asks for the result, and for
 * a password when the file is locked. `unlock` sends only the password, as
 * the worker kept the bytes it fetched.
 */
function useOfficeResult(op, url, name, onFail, accept) {
    const [value, setValue] = useState(null);
    const [lock, setLock] = useState(null);
    const client = useRef(null);
    const acceptRef = useRef(accept);
    acceptRef.current = accept;
    useEffect(() => {
        setValue(null);
        setLock(null);
        const worker = previewClient((msg) => {
            if (msg.type === "password")
                setLock({ incorrect: msg.incorrect });
            else if (msg.type === "result") {
                const next = acceptRef.current(msg.value);
                if (next === null)
                    return;
                setValue(next);
                worker.close();
            }
            else if (msg.type === "error") {
                worker.close();
                onFail(msg.message);
            }
        });
        client.current = worker;
        worker.send({ op, url, name });
        return () => {
            worker.close();
            client.current = null;
        };
    }, [op, url, name, onFail]);
    const unlock = useCallback((password) => {
        setLock(null);
        client.current?.send({ op: "unlock", password });
    }, []);
    const prompt = lock ? (_jsx("div", { className: "mv-doc mv-doc--structured", children: _jsx(PasswordPrompt, { incorrect: lock.incorrect, onSubmit: unlock }) })) : null;
    return { value, prompt };
}
/**
 * Word (.docx) preview: fetches bounded bytes in the worker and renders Word
 * pages into calm Dalin #1c1c1c chrome with docx-preview.
 */
export function DocxDoc({ url, name, onFail }) {
    const { value: blob, prompt } = useOfficeResult("docx", url, name, onFail, (v) => (v instanceof Blob ? v : null));
    const hostRef = useRef(null);
    const scrollRef = useRef(null);
    useEffect(() => {
        const container = hostRef.current;
        if (!blob || !container)
            return;
        let alive = true;
        container.innerHTML = "";
        import("docx-preview")
            .then(({ renderAsync }) => {
            if (!alive)
                return;
            return renderAsync(blob, container, undefined, {
                className: "mv-docx",
                inWrapper: true,
                breakPages: true,
                renderAltChunks: false,
                ignoreWidth: false,
                ignoreHeight: false,
            });
        })
            .catch(() => {
            if (alive)
                onFail("Couldn't render this document");
        });
        return () => {
            alive = false;
            container.innerHTML = "";
        };
    }, [blob, onFail]);
    if (prompt)
        return prompt;
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [!blob && _jsx("div", { className: "mv-doc-note", children: "Loading document\u2026" }), _jsx("div", { className: "mv-doc-scroll mv-doc-scroll--docx", ref: scrollRef, children: _jsx("div", { ref: hostRef, className: "mv-docx-host" }) }), _jsx(PreviewSelectionBar, { containerRef: scrollRef })] }));
}
/** Excel column letters: 0 -> A, 25 -> Z, 26 -> AA. */
export function excelColumnLabel(index) {
    let n = index + 1;
    let out = "";
    while (n > 0) {
        const rem = (n - 1) % 26;
        out = String.fromCharCode(65 + rem) + out;
        n = Math.floor((n - 1) / 26);
    }
    return out;
}
/**
 * Spreadsheet (.xlsx) preview with sheet tabs and paged cells.
 */
export function XlsxDoc({ url, name, onFail }) {
    const { value: sheets, prompt } = useOfficeResult("xlsx", url, name, onFail, (v) => (Array.isArray(v) ? v : null));
    if (prompt)
        return prompt;
    if (!sheets)
        return _jsx("div", { className: "mv-doc-note", children: "Loading spreadsheet\u2026" });
    return _jsx(SheetsView, { sheets: sheets });
}
/**
 * Tabs of tables, a page of rows at a time: an Excel or OpenDocument
 * workbook, or a database's tables (0.37). `headers` names a tab's
 * columns; left out, they are Excel's letters. `note` is a line for a tab
 * whose table couldn't be read whole.
 */
export function SheetsView({ sheets, headers, notes, empty = "No sheets in this workbook", label = "Sheets", }) {
    const [active, setActive] = useState(0);
    const [start, setStart] = useState(0);
    const scrollRef = useRef(null);
    if (sheets.length === 0)
        return _jsx("div", { className: "mv-doc-note", children: empty });
    const index = Math.min(active, sheets.length - 1);
    const sheet = sheets[index];
    const names = headers?.(index);
    const note = notes?.(index);
    const totalRows = sheet.rows.length;
    const pageRows = sheet.rows.slice(start, start + PAGE_ROWS);
    const rangeEnd = Math.min(totalRows, start + PAGE_ROWS);
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [_jsx("div", { className: "mv-doc-tabs", role: "tablist", "aria-label": label, children: sheets.map((s, i) => (_jsx("button", { type: "button", role: "tab", "aria-selected": i === active, className: i === active ? "mv-doc-tab is-active" : "mv-doc-tab", onClick: () => {
                                setActive(i);
                                setStart(0);
                                scrollRef.current?.scrollTo({ top: 0, left: 0 });
                            }, children: s.name }, s.name + i))) }), _jsxs("div", { className: "mv-doc-bar-end", children: [_jsxs("span", { className: "mv-doc-meta", children: [totalRows.toLocaleString(), " ", totalRows === 1 ? "row" : "rows", " \u00B7 ", sheet.columns.toLocaleString(), " ", sheet.columns === 1 ? "column" : "columns"] }), totalRows > PAGE_ROWS && (_jsx(PageControls, { label: `${(start + 1).toLocaleString()}-${rangeEnd.toLocaleString()}`, canPrev: start > 0, canNext: start + PAGE_ROWS < totalRows, onPrev: () => {
                                    setStart((s) => Math.max(0, s - PAGE_ROWS));
                                    scrollRef.current?.scrollTo({ top: 0 });
                                }, onNext: () => {
                                    setStart((s) => s + PAGE_ROWS);
                                    scrollRef.current?.scrollTo({ top: 0 });
                                } }))] })] }), note ? _jsx("div", { className: "mv-doc-note mv-doc-note--inline", children: note }) : null, _jsx("div", { className: "mv-doc-scroll", ref: scrollRef, children: _jsxs("table", { className: "mv-doc-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: "mv-doc-rn", "aria-label": "Row" }), Array.from({ length: sheet.columns }, (_, c) => (_jsx("th", { children: names?.[c] ?? excelColumnLabel(c) }, c)))] }) }), _jsx("tbody", { children: pageRows.map((row, r) => (_jsxs("tr", { children: [_jsx("td", { className: "mv-doc-rn", children: start + r + 1 }), Array.from({ length: sheet.columns }, (_, c) => (_jsx("td", { children: row[c] ?? "" }, c)))] }, start + r))) })] }) }), _jsx(PreviewSelectionBar, { containerRef: scrollRef })] }));
}
/**
 * Presentation (.pptx) preview with slide navigation and clean blob URL cleanup
 * for embedded slide images.
 */
export function PptxDoc({ url, name, onFail }) {
    const { value: slides, prompt } = useOfficeResult("pptx", url, name, onFail, (v) => (Array.isArray(v) ? v : null));
    const [index, setIndex] = useState(0);
    const stageRef = useRef(null);
    const slide = slides?.[Math.min(index, Math.max(0, (slides?.length ?? 1) - 1))] ?? null;
    const imageUrls = useMemo(() => {
        if (!slide)
            return new Map();
        const map = new Map();
        slide.shapes.forEach((shape, i) => {
            if (shape.image)
                map.set(i, URL.createObjectURL(shape.image));
        });
        return map;
    }, [slide]);
    useEffect(() => {
        return () => {
            for (const blobUrl of imageUrls.values())
                URL.revokeObjectURL(blobUrl);
        };
    }, [imageUrls]);
    if (prompt)
        return prompt;
    if (!slides)
        return _jsx("div", { className: "mv-doc-note", children: "Loading presentation\u2026" });
    if (!slide)
        return _jsx("div", { className: "mv-doc-note", children: "No slides in this presentation" });
    const ratio = slide.width > 0 && slide.height > 0 ? slide.width / slide.height : 16 / 9;
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [_jsxs("span", { className: "mv-doc-meta", children: ["Slide ", index + 1, " of ", slides.length] }), slides.length > 1 && (_jsx("div", { className: "mv-doc-bar-end", children: _jsx(PageControls, { label: `${index + 1} / ${slides.length}`, canPrev: index > 0, canNext: index < slides.length - 1, onPrev: () => setIndex((i) => Math.max(0, i - 1)), onNext: () => setIndex((i) => Math.min(slides.length - 1, i + 1)) }) }))] }), _jsx("div", { className: "mv-doc-scroll mv-doc-scroll--slide", ref: stageRef, children: _jsx("div", { className: "mv-slide", style: { aspectRatio: `${ratio}` }, children: slide.shapes.map((shape, i) => {
                        const left = `${(shape.x / Math.max(1, slide.width)) * 100}%`;
                        const top = `${(shape.y / Math.max(1, slide.height)) * 100}%`;
                        const width = `${(shape.width / Math.max(1, slide.width)) * 100}%`;
                        const height = `${(shape.height / Math.max(1, slide.height)) * 100}%`;
                        const imgUrl = imageUrls.get(i);
                        return (_jsx("div", { className: "mv-slide-shape", style: { left, top, width, height }, children: imgUrl ? (
                            // Decoded embedded slide image blob URL.
                            // eslint-disable-next-line @next/next/no-img-element
                            _jsx("img", { src: imgUrl, alt: "", className: "mv-slide-img" })) : shape.text ? (_jsx("div", { className: "mv-slide-text", style: { fontSize: `clamp(11px, ${Math.max(12, Math.min(48, shape.size ?? 18)) * 0.085}vw, ${Math.max(12, Math.min(44, shape.size ?? 18))}px)` }, children: shape.text })) : null }, i));
                    }) }) }), _jsx(PreviewSelectionBar, { containerRef: stageRef })] }));
}
const INLINE_MEMBER_KINDS = new Set(["text", "markdown", "csv", "image", "pdf"]);
function entryBaseName(entry, folder) {
    const rel = entry.name.slice(folder.length);
    return entry.dir ? rel.replace(/\/$/, "") : rel;
}
function parentFolder(folder) {
    const trimmed = folder.replace(/\/$/, "");
    const slash = trimmed.lastIndexOf("/");
    return slash >= 0 ? trimmed.slice(0, slash + 1) : "";
}
function zipEntryIcon(dir, kind) {
    if (dir)
        return Folder;
    if (kind === "image")
        return ImageIcon;
    if (kind === "text" || kind === "markdown" || kind === "csv")
        return FileText;
    return FileIcon;
}
function ZipEntryRow({ entry, folder, onStepFolder, onOpenMember, }) {
    const label = entryBaseName(entry, folder);
    const kind = entry.dir ? null : previewKind(label, null);
    const previewable = Boolean(entry.dir || (kind && INLINE_MEMBER_KINDS.has(kind)));
    const Icon = zipEntryIcon(entry.dir, kind);
    return (_jsxs("button", { type: "button", role: "listitem", className: previewable ? "mv-zip-row is-interactive" : "mv-zip-row", disabled: !previewable, onClick: () => (entry.dir ? onStepFolder(entry.name) : onOpenMember(entry)), children: [_jsxs("span", { className: "mv-zip-name", children: [_jsx(Icon, { "aria-hidden": true, className: "mv-zip-ico" }), _jsx(MidName, { name: label, file: !entry.dir })] }), _jsx("span", { className: "mv-zip-num", children: entry.dir ? "-" : formatBytes(entry.size) }), _jsx("span", { className: "mv-zip-mod", children: entry.modified ? formatDateTime(entry.modified) : "-" })] }));
}
function ZipMemberList({ items, folder, onStepFolder, onOpenMember, }) {
    if (items.length === 0)
        return _jsx("div", { className: "mv-doc-note", children: "Empty folder" });
    return (_jsxs("div", { className: "mv-zip-list", role: "list", "aria-label": "Archive contents", children: [_jsxs("div", { className: "mv-zip-head", "aria-hidden": true, children: [_jsx("span", { children: "Name" }), _jsx("span", { className: "mv-zip-num", children: "Size" }), _jsx("span", { children: "Modified" })] }), items.map((entry) => (_jsx(ZipEntryRow, { entry: entry, folder: folder, onStepFolder: onStepFolder, onOpenMember: onOpenMember }, entry.name)))] }));
}
function isMemberBlob(value) {
    return Boolean(value && typeof value === "object" && "blob" in value && "name" in value);
}
function useZipWorker(url, name, onFail, op) {
    const [entries, setEntries] = useState(null);
    const [member, setMember] = useState(null);
    const [memberLoading, setMemberLoading] = useState(false);
    const [memberError, setMemberError] = useState(null);
    const clientRef = useRef(null);
    useEffect(() => {
        setEntries(null);
        setMember(null);
        setMemberLoading(false);
        setMemberError(null);
        const client = previewClient((msg) => {
            if (msg.type === "result" && Array.isArray(msg.value)) {
                setEntries(msg.value);
                return;
            }
            if (msg.type === "result" && isMemberBlob(msg.value)) {
                const got = msg.value;
                const kind = previewKind(got.name, null) ?? "text";
                const nextUrl = URL.createObjectURL(got.blob);
                setMember((prev) => {
                    if (prev)
                        URL.revokeObjectURL(prev.url);
                    return { name: got.name, kind, url: nextUrl };
                });
                setMemberLoading(false);
                return;
            }
            if (msg.type === "error") {
                setMemberLoading((wasLoading) => {
                    if (wasLoading)
                        setMemberError(msg.message);
                    else
                        onFail(msg.message);
                    return false;
                });
            }
        });
        clientRef.current = client;
        client.send({ op, url, name });
        return () => {
            client.close();
            if (clientRef.current === client)
                clientRef.current = null;
            setMember((prev) => {
                if (prev)
                    URL.revokeObjectURL(prev.url);
                return null;
            });
        };
    }, [url, name, onFail, op]);
    const requestMember = (entryName) => {
        setMemberError(null);
        setMemberLoading(true);
        clientRef.current?.send({ op: "member", name: entryName });
    };
    const closeMember = () => {
        setMember((prev) => {
            if (prev)
                URL.revokeObjectURL(prev.url);
            return null;
        });
        setMemberError(null);
    };
    return { entries, member, memberLoading, memberError, setMemberError, requestMember, closeMember };
}
/**
 * ZIP archive browser: lists folders and files matching Drive's file-row
 * language, steps into folders and text/image members without extracting, and
 * preserves scroll position on Back.
 */
/** A file opened from inside an archive, with the way back to its folder. */
function OpenedMember({ member, onBack, render }) {
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [_jsxs("button", { type: "button", className: "mv-doc-btn mv-doc-btn--back", onClick: onBack, children: [_jsx(ArrowLeft, { "aria-hidden": true }), _jsx("span", { children: "Back" })] }), _jsx("span", { className: "mv-doc-meta mv-doc-meta--path", children: member.name.split("/").pop() ?? member.name })] }), _jsx("div", { className: "mv-doc-member-stage", children: render(member) })] }));
}
export function ZipDoc({ url, name, onFail, renderMember, op, }) {
    const [folder, setFolder] = useState("");
    const scrollerRef = useRef(null);
    const scrollByFolder = useRef(new Map());
    const { entries, member, memberLoading, memberError, setMemberError, requestMember, closeMember } = useZipWorker(url, name, onFail, op);
    useEffect(() => {
        setFolder("");
        scrollByFolder.current.clear();
    }, [url, name]);
    useLayoutEffect(() => {
        if (member || !scrollerRef.current)
            return;
        scrollerRef.current.scrollTop = scrollByFolder.current.get(folder) ?? 0;
    }, [folder, member]);
    const items = useMemo(() => (entries ? archiveChildren(entries, folder) : []), [entries, folder]);
    const saveScroll = () => {
        if (scrollerRef.current)
            scrollByFolder.current.set(folder, scrollerRef.current.scrollTop);
    };
    const stepIntoFolder = (nextFolder) => {
        saveScroll();
        setMemberError(null);
        setFolder(nextFolder);
    };
    const openMember = (entry) => {
        const kind = previewKind(entryBaseName(entry, folder), null);
        if (!kind || !INLINE_MEMBER_KINDS.has(kind))
            return;
        saveScroll();
        requestMember(entry.name);
    };
    if (!entries)
        return _jsx("div", { className: "mv-doc-note", children: "Loading archive\u2026" });
    if (member)
        return _jsx(OpenedMember, { member: member, onBack: closeMember, render: renderMember });
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [folder ? (_jsxs("button", { type: "button", className: "mv-doc-btn mv-doc-btn--back", onClick: () => setFolder(parentFolder), children: [_jsx(ArrowLeft, { "aria-hidden": true }), _jsx("span", { children: "Back" })] })) : null, _jsx("span", { className: "mv-doc-meta mv-doc-meta--path", children: folder || "Archive root" }), _jsxs("span", { className: "mv-doc-bar-end mv-doc-meta", children: [items.length.toLocaleString(), " ", items.length === 1 ? "item" : "items"] })] }), memberLoading && _jsx("div", { className: "mv-doc-status", children: "Opening member\u2026" }), memberError && _jsx("div", { className: "mv-doc-status", children: memberError }), _jsx("div", { className: "mv-doc-scroll", ref: scrollerRef, children: _jsx(ZipMemberList, { items: items, folder: folder, onStepFolder: stepIntoFolder, onOpenMember: openMember }) })] }));
}
//# sourceMappingURL=preview-doc-views.js.map