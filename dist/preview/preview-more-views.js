"use client";
import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The preview kinds 0.37 adds, from T3 Code's file previews. Each heavy
 * reader loads in the worker only when its kind opens (see
 * preview-engine.ts), and Mermaid renders there too, with no page DOM.
 */
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { previewClient } from "./preview-client.js";
import { PageControls, SheetsView, TextCsvMarkdownDoc } from "./preview-doc-views.js";
import { FONT_GLYPHS, FONT_SAMPLE, FONT_SIZES, fontName } from "./preview-font.js";
/** One worker round: sends `request` and keeps the first result `accept` takes. */
function useWorker(request, onFail, accept) {
    const [value, setValue] = useState(null);
    const key = JSON.stringify(request);
    const acceptRef = useRef(accept);
    acceptRef.current = accept;
    useEffect(() => {
        setValue(null);
        const client = previewClient((msg) => {
            if (msg.type === "result") {
                const next = acceptRef.current(msg.value);
                if (next === null)
                    return;
                setValue(next);
                client.close();
            }
            else if (msg.type === "error") {
                client.close();
                onFail(msg.message);
            }
        });
        client.send(JSON.parse(key));
        return () => client.close();
    }, [key, onFail]);
    return value;
}
const isArray = (v) => (Array.isArray(v) ? v : null);
const loading = (what) => _jsxs("div", { className: "mv-doc-note", children: ["Loading ", what, "\u2026"] });
/** A page's source or the thing it draws, from one toggle in the bar. */
function SourceToggle({ source, onChange, children }) {
    return (_jsxs("div", { className: "mv-doc-bar", children: [children, _jsx("div", { className: "mv-doc-bar-end", children: _jsx("button", { type: "button", className: "mv-doc-btn mv-doc-btn--label", "aria-pressed": source, onClick: () => onChange(!source), children: source ? "Preview" : "Source" }) })] }));
}
export function AudioDoc({ url, name, onFail }) {
    return (_jsx("div", { className: "mv-doc mv-doc--media", children: _jsxs("div", { className: "mv-media-card", children: [_jsx("span", { className: "mv-media-name", children: name }), _jsx("audio", { className: "mv-media-audio", controls: true, preload: "metadata", src: url, onError: () => onFail(true) })] }) }));
}
export function VideoDoc({ url, name, onFail }) {
    return (_jsx("div", { className: "mv-doc mv-doc--media", children: _jsx("video", { className: "mv-media-video", controls: true, playsInline: true, preload: "metadata", src: url, "aria-label": name, onError: () => onFail(true) }) }));
}
const HTML_LIMIT = 4 * 1024 * 1024;
/** Nothing in a previewed page may reach the network or run. */
const PAGE_POLICY = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">`;
async function fetchText(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok)
        throw new Error("File did not load");
    const blob = await response.blob();
    if (blob.size > HTML_LIMIT)
        throw new Error("File exceeds the preview limit");
    return blob.text();
}
/** An HTML file drawn in a sandboxed frame that runs nothing and loads nothing, with its source a toggle away. */
export function HtmlDoc({ url, name, onFail }) {
    const [html, setHtml] = useState(null);
    const [source, setSource] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        fetchText(url, controller.signal).then(setHtml, (error) => {
            if (!controller.signal.aborted)
                onFail(error instanceof Error ? error.message : true);
        });
        return () => controller.abort();
    }, [url, onFail]);
    if (html === null)
        return loading("page");
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsx(SourceToggle, { source: source, onChange: setSource }), _jsx("div", { className: "mv-doc-scroll", children: source ? (_jsx(TextCsvMarkdownDoc, { kind: "text", url: url, name: name, onFail: onFail })) : (_jsx("iframe", { className: "mv-doc-frame", title: name, sandbox: "", referrerPolicy: "no-referrer", srcDoc: PAGE_POLICY + html })) })] }));
}
/** A font's own name, a grid of its glyphs and a waterfall of sizes, drawn with the file itself. */
export function FontDoc({ url, name, onFail }) {
    const [font, setFont] = useState(null);
    useEffect(() => {
        const controller = new AbortController();
        let face = null;
        (async () => {
            const response = await fetch(url, { signal: controller.signal });
            if (!response.ok)
                throw new Error("File did not load");
            const bytes = new Uint8Array(await response.arrayBuffer());
            const family = `dl-preview-${Math.random().toString(36).slice(2)}`;
            face = new FontFace(family, bytes);
            await face.load();
            if (controller.signal.aborted)
                return;
            document.fonts.add(face);
            setFont({ family, title: fontName(bytes) ?? name.replace(/\.[^.]+$/, "") });
        })().catch((error) => {
            if (!controller.signal.aborted)
                onFail(error instanceof Error && error.message === "File did not load" ? error.message : "This font couldn't be read");
        });
        return () => {
            controller.abort();
            if (face)
                document.fonts.delete(face);
        };
    }, [url, name, onFail]);
    if (!font)
        return loading("font");
    const style = { fontFamily: `"${font.family}"` };
    return (_jsx("div", { className: "mv-doc mv-doc--structured", children: _jsx("div", { className: "mv-doc-scroll", children: _jsxs("div", { className: "mv-font", children: [_jsx("div", { className: "mv-font-title", style: style, children: font.title }), _jsx("div", { className: "mv-font-grid", style: style, "aria-label": "Glyphs", children: FONT_GLYPHS.map((glyph) => (_jsx("span", { className: "mv-font-glyph", children: glyph }, glyph))) }), _jsx("div", { className: "mv-font-waterfall", children: FONT_SIZES.map((size) => (_jsxs("div", { className: "mv-font-row", children: [_jsx("span", { className: "mv-font-size", children: size }), _jsx("span", { className: "mv-font-sample", style: { ...style, fontSize: size }, children: FONT_SAMPLE })] }, size))) })] }) }) }));
}
/** A Mermaid diagram, rendered in the worker and shown as a picture, so nothing in it can run or load. */
export function MermaidDoc({ url, name, onFail }) {
    const svg = useWorker({ op: "mermaid", url, name }, onFail, (v) => (typeof v === "string" ? v : null));
    const [source, setSource] = useState(false);
    if (svg === null)
        return loading("diagram");
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsx(SourceToggle, { source: source, onChange: setSource }), _jsx("div", { className: "mv-doc-scroll", children: source ? (_jsx(TextCsvMarkdownDoc, { kind: "text", url: url, name: name, onFail: onFail })) : (_jsx("div", { className: "mv-diagram", children: _jsx("img", { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, alt: `Diagram from ${name}` }) })) })] }));
}
/** A database's tables, a tab each, with their column names and first 200 rows. */
export function SqliteDoc({ url, name, onFail }) {
    const tables = useWorker({ op: "sqlite", url, name }, onFail, (isArray));
    if (!tables)
        return loading("database");
    const sheets = tables.map((t) => ({ name: t.name, rows: t.rows, columns: t.columns.length }));
    return (_jsx(SheetsView, { sheets: sheets, label: "Tables", empty: "No tables in this database", headers: (i) => tables[i].columns, notes: (i) => {
            const t = tables[i];
            if (t.note)
                return t.note;
            return t.count > t.rows.length ? `Showing the first ${t.rows.length.toLocaleString()} of ${t.count.toLocaleString()} rows` : undefined;
        } }));
}
export function OdsDoc({ url, name, onFail }) {
    const sheets = useWorker({ op: "ods", url, name }, onFail, (isArray));
    if (!sheets)
        return loading("spreadsheet");
    return _jsx(SheetsView, { sheets: sheets });
}
/** Runs of list items joined into one list, so each draws as a `<ul>`. */
export function groupBlocks(blocks) {
    const out = [];
    for (const block of blocks) {
        const last = out.at(-1);
        if (block.kind !== "item")
            out.push(block);
        else if (last?.kind === "list")
            last.items.push(block.text);
        else
            out.push({ kind: "list", items: [block.text] });
    }
    return out;
}
function GroupView({ group }) {
    switch (group.kind) {
        case "list":
            return (_jsx("ul", { children: group.items.map((text, n) => (_jsx("li", { children: text }, n))) }));
        case "heading": {
            const Tag = `h${Math.min(4, group.level)}`;
            return _jsx(Tag, { children: group.text });
        }
        case "table":
            return (_jsx("table", { className: "mv-doc-table", children: _jsx("tbody", { children: group.rows.map((row, r) => (_jsx("tr", { children: row.map((cell, c) => (_jsx("td", { children: cell }, c))) }, r))) }) }));
        default:
            return group.kind === "paragraph" && group.text ? _jsx("p", { children: group.text }) : _jsx("p", { className: "mv-doc-blank", "aria-hidden": true });
    }
}
function Blocks({ blocks }) {
    return (_jsx(_Fragment, { children: groupBlocks(blocks).map((group, i) => (_jsx(GroupView, { group: group }, i))) }));
}
/** An OpenDocument text or an RTF file: its words, in the reading view Markdown uses. */
export function OdtDoc({ url, name, onFail }) {
    const blocks = useWorker({ op: "odt", url, name }, onFail, (isArray));
    if (!blocks)
        return loading("document");
    return (_jsx("div", { className: "mv-doc mv-doc--structured", children: _jsx("div", { className: "mv-doc-scroll", children: _jsx("article", { className: "mv-doc-md", children: _jsx(Blocks, { blocks: blocks }) }) }) }));
}
export function RtfDoc({ url, name, onFail }) {
    const paragraphs = useWorker({ op: "rtf", url, name }, onFail, (isArray));
    if (!paragraphs)
        return loading("document");
    return (_jsx("div", { className: "mv-doc mv-doc--structured", children: _jsx("div", { className: "mv-doc-scroll", children: _jsx("article", { className: "mv-doc-md mv-doc-md--plain", children: _jsx(Blocks, { blocks: paragraphs.map((text) => ({ kind: "paragraph", text })) }) }) }) }));
}
/** An OpenDocument presentation: each slide's name and the text on it. */
export function OdpDoc({ url, name, onFail }) {
    const slides = useWorker({ op: "odp", url, name }, onFail, (isArray));
    if (!slides)
        return loading("presentation");
    if (!slides.length)
        return _jsx("div", { className: "mv-doc-note", children: "No slides in this presentation" });
    return (_jsx("div", { className: "mv-doc mv-doc--structured", children: _jsx("div", { className: "mv-doc-scroll", children: _jsx("div", { className: "mv-odp", children: slides.map((slide, i) => (_jsxs("section", { className: "mv-odp-slide", "aria-label": `Slide ${i + 1}`, children: [_jsx("span", { className: "mv-odp-number", children: i + 1 }), slide.lines.map((line, n) => (_jsx("p", { className: n === 0 ? "mv-odp-title" : undefined, children: line }, n)))] }, i))) }) }) }));
}
/** A notebook's cells: markdown as prose, code with its run count, outputs under it. */
export function NotebookDoc({ url, name, onFail }) {
    const book = useWorker({ op: "ipynb", url, name }, onFail, (v) => (v && typeof v === "object" && "cells" in v ? v : null));
    if (!book)
        return loading("notebook");
    return (_jsx("div", { className: "mv-doc mv-doc--structured", children: _jsx("div", { className: "mv-doc-scroll", children: _jsx("div", { className: "mv-nb", children: book.cells.map((cell, i) => cell.kind === "markdown" ? (_jsx("article", { className: "mv-doc-md mv-nb-md", children: _jsx(ReactMarkdown, { remarkPlugins: [remarkGfm], children: cell.source }) }, i)) : (_jsxs("div", { className: "mv-nb-cell", children: [_jsx("span", { className: "mv-nb-count", children: cell.kind === "code" ? `[${cell.count ?? " "}]` : "" }), _jsxs("div", { className: "mv-nb-body", children: [_jsx("pre", { className: "mv-nb-code", children: cell.source }), cell.outputs.map((out, n) => out.kind === "image" ? (_jsx("img", { className: "mv-nb-image", src: out.src, alt: `Output ${n + 1} of cell ${i + 1}` }, n)) : (_jsx("pre", { className: "mv-nb-output", "data-error": out.error ? "" : undefined, children: out.text }, n)))] })] }, i))) }) }) }));
}
const isBook = (v) => Boolean(v && typeof v === "object" && "chapters" in v);
const isChapter = (v) => Boolean(v && typeof v === "object" && "html" in v);
/** One worker holds the book open, so each chapter after the first is one more round. */
function useEpub(url, name, index, onFail) {
    const [book, setBook] = useState(null);
    const [page, setPage] = useState(null);
    const client = useRef(null);
    useEffect(() => {
        setBook(null);
        setPage(null);
        const worker = previewClient((msg) => {
            if (msg.type === "error")
                return onFail(msg.message);
            const value = msg.type === "result" ? msg.value : null;
            if (isBook(value))
                setBook(value);
            else if (isChapter(value))
                setPage(value);
        });
        client.current = worker;
        worker.send({ op: "epub", url, name });
        return () => {
            worker.close();
            client.current = null;
        };
    }, [url, name, onFail]);
    const path = book?.chapters[index]?.path;
    useEffect(() => {
        if (path)
            client.current?.send({ op: "chapter", path });
    }, [path]);
    return { book, page: page && page.path === path ? page : null };
}
/** An EPUB book, a chapter at a time, on a white page in a sandboxed frame. */
export function EpubDoc({ url, name, onFail }) {
    const [index, setIndex] = useState(0);
    const { book, page } = useEpub(url, name, index, onFail);
    if (!book)
        return loading("book");
    const count = book.chapters.length;
    const title = book.title || name;
    return (_jsxs("div", { className: "mv-doc mv-doc--structured", children: [_jsxs("div", { className: "mv-doc-bar", children: [_jsx("span", { className: "mv-doc-meta mv-doc-meta--path", children: title }), _jsx("div", { className: "mv-doc-bar-end", children: _jsx(PageControls, { label: `Chapter ${index + 1} of ${count}`, canPrev: index > 0, canNext: index < count - 1, onPrev: () => setIndex((i) => Math.max(0, i - 1)), onNext: () => setIndex((i) => Math.min(count - 1, i + 1)) }) })] }), _jsx("div", { className: "mv-doc-scroll", children: page ? (_jsx("iframe", { className: "mv-doc-frame mv-doc-frame--page", title: `${title}, chapter ${index + 1}`, sandbox: "", referrerPolicy: "no-referrer", srcDoc: page.html })) : (loading("chapter")) })] }));
}
//# sourceMappingURL=preview-more-views.js.map