"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, File as FileIcon, FileText, Folder, Image as ImageIcon, ZoomIn, ZoomOut, } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { formatBytes, formatDateTime, MidName } from "./format.js";
import { previewKind } from "./preview-kind.js";
import { previewClient } from "./preview-client.js";
import { archiveChildren, PAGE_ROWS, } from "./preview-data.js";
import { PreviewSelectionBar } from "./preview-selection-bar.js";
const FALLBACK_IMAGE_RE = /\.(hei[cf]|tiff?)$/i;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
function clampZoom(z) {
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
}
function pinchDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
}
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
function useImageZoom(resetKey) {
    const [zoom, setZoom] = useState("fit");
    const pinchRef = useRef(null);
    useEffect(() => {
        setZoom("fit");
    }, [resetKey]);
    const stepZoom = (delta) => setZoom((prev) => clampZoom((prev === "fit" ? 1 : prev) + delta));
    const toggleFit = () => setZoom((prev) => (prev === "fit" ? 1 : "fit"));
    const onWheel = (e) => {
        if (!e.ctrlKey && !e.metaKey)
            return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        setZoom((prev) => clampZoom((prev === "fit" ? 1 : prev) * factor));
    };
    const onTouchStart = (e) => {
        if (e.touches.length === 2) {
            pinchRef.current = { dist: pinchDistance(e.touches), start: zoom === "fit" ? 1 : zoom };
        }
    };
    const onTouchMove = (e) => {
        if (e.touches.length !== 2 || !pinchRef.current)
            return;
        const ratio = pinchDistance(e.touches) / Math.max(1, pinchRef.current.dist);
        setZoom(clampZoom(pinchRef.current.start * ratio));
    };
    const onTouchEnd = () => {
        pinchRef.current = null;
    };
    return { zoom, stepZoom, toggleFit, onWheel, onTouchStart, onTouchMove, onTouchEnd };
}
/**
 * Image preview with fit / 100% / Ctrl-wheel & pinch zoom and lazy worker
 * fallback for HEIC and TIFF when native browser decoding fails.
 */
export function ImageDoc({ url, name, onFail }) {
    const { src, decoding, handleError } = useImageFallback(url, name, onFail);
    const { zoom, stepZoom, toggleFit, onWheel, onTouchStart, onTouchMove, onTouchEnd } = useImageZoom(url);
    const zoomLabel = zoom === "fit" ? "Fit" : `${Math.round(zoom * 100)}%`;
    return (_jsxs("div", { className: "mv-doc mv-doc--image", onWheel: onWheel, onTouchStart: onTouchStart, onTouchMove: onTouchMove, onTouchEnd: onTouchEnd, children: [_jsxs("div", { className: "mv-doc-bar", role: "toolbar", "aria-label": "Image zoom", children: [_jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Zoom out", onClick: () => stepZoom(-0.25), disabled: zoom !== "fit" && zoom <= MIN_ZOOM, children: _jsx(ZoomOut, { "aria-hidden": true }) }), _jsx("button", { type: "button", className: "mv-doc-btn mv-doc-btn--label", "aria-label": zoom === "fit" ? "Actual size (100%)" : "Fit to window", onClick: toggleFit, children: zoomLabel }), _jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Zoom in", onClick: () => stepZoom(0.25), disabled: zoom !== "fit" && zoom >= MAX_ZOOM, children: _jsx(ZoomIn, { "aria-hidden": true }) })] }), _jsx("div", { className: zoom === "fit" ? "mv-img-wrap is-fit" : "mv-img-wrap is-zoomed", children: decoding ? (_jsx("div", { className: "mv-doc-note", children: "Decoding image\u2026" })) : (
                // Same-origin, signed, or decoded blob URL, which next/image cannot optimize.
                // eslint-disable-next-line @next/next/no-img-element
                _jsx("img", { className: "mv-doc-img", src: src, alt: name, onError: handleError, style: zoom === "fit"
                        ? undefined
                        : { width: "auto", height: "auto", maxWidth: "none", maxHeight: "none", transform: `scale(${zoom})`, transformOrigin: "top left" } })) })] }));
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
function PageControls({ label, canPrev, canNext, onPrev, onNext, pageHint, }) {
    return (_jsxs("span", { className: "mv-doc-pager", title: pageHint, children: [_jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Previous page", disabled: !canPrev, onClick: onPrev, children: _jsx(ChevronLeft, { "aria-hidden": true }) }), _jsx("span", { className: "mv-doc-pager-label", children: label }), _jsx("button", { type: "button", className: "mv-doc-btn", "aria-label": "Next page", disabled: !canNext, onClick: onNext, children: _jsx(ChevronRight, { "aria-hidden": true }) })] }));
}
/**
 * Word (.docx) preview: fetches bounded bytes in the worker and renders Word
 * pages into calm Dalin #1c1c1c chrome with docx-preview.
 */
export function DocxDoc({ url, name, onFail }) {
    const [blob, setBlob] = useState(null);
    const hostRef = useRef(null);
    const scrollRef = useRef(null);
    useEffect(() => {
        setBlob(null);
        const client = previewClient((msg) => {
            if (msg.type === "result" && msg.value instanceof Blob) {
                setBlob(msg.value);
                client.close();
            }
            else if (msg.type === "error") {
                client.close();
                onFail(msg.message);
            }
        });
        client.send({ op: "docx", url, name });
        return () => client.close();
    }, [url, name, onFail]);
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
    const [sheets, setSheets] = useState(null);
    const [active, setActive] = useState(0);
    const [start, setStart] = useState(0);
    const scrollRef = useRef(null);
    useEffect(() => {
        setSheets(null);
        setActive(0);
        setStart(0);
        const client = previewClient((msg) => {
            if (msg.type === "result" && Array.isArray(msg.value)) {
                setSheets(msg.value);
                client.close();
            }
            else if (msg.type === "error") {
                client.close();
                onFail(msg.message);
            }
        });
        client.send({ op: "xlsx", url, name });
        return () => client.close();
    }, [url, name, onFail]);
    if (!sheets)
        return _jsx("div", { className: "mv-doc-note", children: "Loading spreadsheet\u2026" });
    if (sheets.length === 0)
        return _jsx("div", { className: "mv-doc-note", children: "No sheets in this workbook" });
    const sheet = sheets[Math.min(active, sheets.length - 1)];
    const totalRows = sheet.rows.length;
    const pageRows = sheet.rows.slice(start, start + PAGE_ROWS);
    const rangeEnd = Math.min(totalRows, start + PAGE_ROWS);
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [_jsx("div", { className: "mv-doc-tabs", role: "tablist", "aria-label": "Sheets", children: sheets.map((s, i) => (_jsx("button", { type: "button", role: "tab", "aria-selected": i === active, className: i === active ? "mv-doc-tab is-active" : "mv-doc-tab", onClick: () => {
                                setActive(i);
                                setStart(0);
                                scrollRef.current?.scrollTo({ top: 0, left: 0 });
                            }, children: s.name }, s.name + i))) }), _jsxs("div", { className: "mv-doc-bar-end", children: [_jsxs("span", { className: "mv-doc-meta", children: [totalRows.toLocaleString(), " ", totalRows === 1 ? "row" : "rows", " \u00B7 ", sheet.columns.toLocaleString(), " ", sheet.columns === 1 ? "column" : "columns"] }), totalRows > PAGE_ROWS && (_jsx(PageControls, { label: `${(start + 1).toLocaleString()}-${rangeEnd.toLocaleString()}`, canPrev: start > 0, canNext: start + PAGE_ROWS < totalRows, onPrev: () => {
                                    setStart((s) => Math.max(0, s - PAGE_ROWS));
                                    scrollRef.current?.scrollTo({ top: 0 });
                                }, onNext: () => {
                                    setStart((s) => s + PAGE_ROWS);
                                    scrollRef.current?.scrollTo({ top: 0 });
                                } }))] })] }), _jsx("div", { className: "mv-doc-scroll", ref: scrollRef, children: _jsxs("table", { className: "mv-doc-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: "mv-doc-rn", "aria-label": "Row" }), Array.from({ length: sheet.columns }, (_, c) => (_jsx("th", { children: excelColumnLabel(c) }, c)))] }) }), _jsx("tbody", { children: pageRows.map((row, r) => (_jsxs("tr", { children: [_jsx("td", { className: "mv-doc-rn", children: start + r + 1 }), Array.from({ length: sheet.columns }, (_, c) => (_jsx("td", { children: row[c] ?? "" }, c)))] }, start + r))) })] }) }), _jsx(PreviewSelectionBar, { containerRef: scrollRef })] }));
}
/**
 * Presentation (.pptx) preview with slide navigation and clean blob URL cleanup
 * for embedded slide images.
 */
export function PptxDoc({ url, name, onFail }) {
    const [slides, setSlides] = useState(null);
    const [index, setIndex] = useState(0);
    const stageRef = useRef(null);
    useEffect(() => {
        setSlides(null);
        setIndex(0);
        const client = previewClient((msg) => {
            if (msg.type === "result" && Array.isArray(msg.value)) {
                setSlides(msg.value);
                client.close();
            }
            else if (msg.type === "error") {
                client.close();
                onFail(msg.message);
            }
        });
        client.send({ op: "pptx", url, name });
        return () => client.close();
    }, [url, name, onFail]);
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
function useZipWorker(url, name, onFail) {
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
        client.send({ op: "zip", url, name });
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
    }, [url, name, onFail]);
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
export function ZipDoc({ url, name, onFail, renderMember, }) {
    const [folder, setFolder] = useState("");
    const scrollerRef = useRef(null);
    const scrollByFolder = useRef(new Map());
    const { entries, member, memberLoading, memberError, setMemberError, requestMember, closeMember } = useZipWorker(url, name, onFail);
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
    if (member) {
        const label = member.name.split("/").pop() ?? member.name;
        return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [_jsxs("button", { type: "button", className: "mv-doc-btn mv-doc-btn--back", onClick: closeMember, children: [_jsx(ArrowLeft, { "aria-hidden": true }), _jsx("span", { children: "Back" })] }), _jsx("span", { className: "mv-doc-meta mv-doc-meta--path", children: label })] }), _jsx("div", { className: "mv-doc-member-stage", children: renderMember(member) })] }));
    }
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [folder ? (_jsxs("button", { type: "button", className: "mv-doc-btn mv-doc-btn--back", onClick: () => setFolder(parentFolder), children: [_jsx(ArrowLeft, { "aria-hidden": true }), _jsx("span", { children: "Back" })] })) : null, _jsx("span", { className: "mv-doc-meta mv-doc-meta--path", children: folder || "Archive root" }), _jsxs("span", { className: "mv-doc-bar-end mv-doc-meta", children: [items.length.toLocaleString(), " ", items.length === 1 ? "item" : "items"] })] }), memberLoading && _jsx("div", { className: "mv-doc-status", children: "Opening member\u2026" }), memberError && _jsx("div", { className: "mv-doc-status", children: memberError }), _jsx("div", { className: "mv-doc-scroll", ref: scrollerRef, children: _jsx(ZipMemberList, { items: items, folder: folder, onStepFolder: stepIntoFolder, onOpenMember: openMember }) })] }));
}
//# sourceMappingURL=preview-doc-views.js.map