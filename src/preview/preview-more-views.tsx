"use client";
/**
 * The preview kinds 0.37 adds, from T3 Code's file previews. Each heavy
 * reader loads in the worker only when its kind opens (see
 * preview-engine.ts), and Mermaid renders there too, with no page DOM.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { previewClient } from "./preview-client.js";
import type { PreviewRequest } from "./preview-engine.js";
import type { Sheet } from "./preview-data.js";
import { PageControls, SheetsView, TextCsvMarkdownDoc } from "./preview-doc-views.js";
import type { EpubBook } from "./preview-epub.js";
import { FONT_GLYPHS, FONT_SAMPLE, FONT_SIZES, fontName } from "./preview-font.js";
import type { Notebook } from "./preview-notebook.js";
import type { DocBlock, OdfSlide } from "./preview-odf.js";
import type { SqliteTable } from "./preview-sqlite.js";

type OnFail = (message: string | true) => void;
type Source = { url: string; name: string; onFail: OnFail };

/** One worker round: sends `request` and keeps the first result `accept` takes. */
function useWorker<T>(request: PreviewRequest, onFail: OnFail, accept: (value: unknown) => T | null): T | null {
  const [value, setValue] = useState<T | null>(null);
  const key = JSON.stringify(request);
  const acceptRef = useRef(accept);
  acceptRef.current = accept;
  useEffect(() => {
    setValue(null);
    const client = previewClient((msg) => {
      if (msg.type === "result") {
        const next = acceptRef.current(msg.value);
        if (next === null) return;
        setValue(next);
        client.close();
      } else if (msg.type === "error") {
        client.close();
        onFail(msg.message);
      }
    });
    client.send(JSON.parse(key) as PreviewRequest);
    return () => client.close();
  }, [key, onFail]);
  return value;
}

const isArray = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : null);
const loading = (what: string) => <div className="mv-doc-note">Loading {what}…</div>;

/** A page's source or the thing it draws, from one toggle in the bar. */
function SourceToggle({ source, onChange, children }: { source: boolean; onChange: (source: boolean) => void; children?: ReactNode }) {
  return (
    <div className="mv-doc-bar">
      {children}
      <div className="mv-doc-bar-end">
        <button type="button" className="mv-doc-btn mv-doc-btn--label" aria-pressed={source} onClick={() => onChange(!source)}>
          {source ? "Preview" : "Source"}
        </button>
      </div>
    </div>
  );
}

export function AudioDoc({ url, name, onFail }: Source) {
  return (
    <div className="mv-doc mv-doc--media">
      <div className="mv-media-card">
        <span className="mv-media-name">{name}</span>
        <audio className="mv-media-audio" controls preload="metadata" src={url} onError={() => onFail(true)} />
      </div>
    </div>
  );
}

export function VideoDoc({ url, name, onFail }: Source) {
  return (
    <div className="mv-doc mv-doc--media">
      <video className="mv-media-video" controls playsInline preload="metadata" src={url} aria-label={name} onError={() => onFail(true)} />
    </div>
  );
}

const HTML_LIMIT = 4 * 1024 * 1024;
/** Nothing in a previewed page may reach the network or run. */
const PAGE_POLICY = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">`;

async function fetchText(url: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("File did not load");
  const blob = await response.blob();
  if (blob.size > HTML_LIMIT) throw new Error("File exceeds the preview limit");
  return blob.text();
}

/** An HTML file drawn in a sandboxed frame that runs nothing and loads nothing, with its source a toggle away. */
export function HtmlDoc({ url, name, onFail }: Source) {
  const [html, setHtml] = useState<string | null>(null);
  const [source, setSource] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetchText(url, controller.signal).then(setHtml, (error: unknown) => {
      if (!controller.signal.aborted) onFail(error instanceof Error ? error.message : true);
    });
    return () => controller.abort();
  }, [url, onFail]);
  if (html === null) return loading("page");
  return (
    <div className="mv-doc mv-doc--structured">
      <SourceToggle source={source} onChange={setSource} />
      <div className="mv-doc-scroll">
        {source ? (
          <TextCsvMarkdownDoc kind="text" url={url} name={name} onFail={onFail} />
        ) : (
          <iframe className="mv-doc-frame" title={name} sandbox="" referrerPolicy="no-referrer" srcDoc={PAGE_POLICY + html} />
        )}
      </div>
    </div>
  );
}

/** A font's own name, a grid of its glyphs and a waterfall of sizes, drawn with the file itself. */
export function FontDoc({ url, name, onFail }: Source) {
  const [font, setFont] = useState<{ family: string; title: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let face: FontFace | null = null;
    (async () => {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("File did not load");
      const bytes = new Uint8Array(await response.arrayBuffer());
      const family = `dl-preview-${Math.random().toString(36).slice(2)}`;
      face = new FontFace(family, bytes);
      await face.load();
      if (controller.signal.aborted) return;
      document.fonts.add(face);
      setFont({ family, title: fontName(bytes) ?? name.replace(/\.[^.]+$/, "") });
    })().catch((error: unknown) => {
      if (!controller.signal.aborted) onFail(error instanceof Error && error.message === "File did not load" ? error.message : "This font couldn't be read");
    });
    return () => {
      controller.abort();
      if (face) document.fonts.delete(face);
    };
  }, [url, name, onFail]);
  if (!font) return loading("font");
  const style = { fontFamily: `"${font.family}"` };
  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-scroll">
        <div className="mv-font">
          <div className="mv-font-title" style={style}>
            {font.title}
          </div>
          <div className="mv-font-grid" style={style} aria-label="Glyphs">
            {FONT_GLYPHS.map((glyph) => (
              <span key={glyph} className="mv-font-glyph">
                {glyph}
              </span>
            ))}
          </div>
          <div className="mv-font-waterfall">
            {FONT_SIZES.map((size) => (
              <div key={size} className="mv-font-row">
                <span className="mv-font-size">{size}</span>
                <span className="mv-font-sample" style={{ ...style, fontSize: size }}>
                  {FONT_SAMPLE}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A Mermaid diagram, rendered in the worker and shown as a picture, so nothing in it can run or load. */
export function MermaidDoc({ url, name, onFail }: Source) {
  const svg = useWorker<string>({ op: "mermaid", url, name }, onFail, (v) => (typeof v === "string" ? v : null));
  const [source, setSource] = useState(false);
  if (svg === null) return loading("diagram");
  return (
    <div className="mv-doc mv-doc--structured">
      <SourceToggle source={source} onChange={setSource} />
      <div className="mv-doc-scroll">
        {source ? (
          <TextCsvMarkdownDoc kind="text" url={url} name={name} onFail={onFail} />
        ) : (
          <div className="mv-diagram">
            <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={`Diagram from ${name}`} />
          </div>
        )}
      </div>
    </div>
  );
}

/** A database's tables, a tab each, with their column names and first 200 rows. */
export function SqliteDoc({ url, name, onFail }: Source) {
  const tables = useWorker({ op: "sqlite", url, name }, onFail, isArray<SqliteTable>);
  if (!tables) return loading("database");
  const sheets: Sheet[] = tables.map((t) => ({ name: t.name, rows: t.rows, columns: t.columns.length }));
  return (
    <SheetsView
      sheets={sheets}
      label="Tables"
      empty="No tables in this database"
      headers={(i) => tables[i]!.columns}
      notes={(i) => {
        const t = tables[i]!;
        if (t.note) return t.note;
        return t.count > t.rows.length ? `Showing the first ${t.rows.length.toLocaleString()} of ${t.count.toLocaleString()} rows` : undefined;
      }}
    />
  );
}

export function OdsDoc({ url, name, onFail }: Source) {
  const sheets = useWorker({ op: "ods", url, name }, onFail, isArray<Sheet>);
  if (!sheets) return loading("spreadsheet");
  return <SheetsView sheets={sheets} />;
}

type Group = DocBlock | { kind: "list"; items: string[] };

/** Runs of list items joined into one list, so each draws as a `<ul>`. */
export function groupBlocks(blocks: DocBlock[]): Group[] {
  const out: Group[] = [];
  for (const block of blocks) {
    const last = out.at(-1);
    if (block.kind !== "item") out.push(block);
    else if (last?.kind === "list") last.items.push(block.text);
    else out.push({ kind: "list", items: [block.text] });
  }
  return out;
}

function GroupView({ group }: { group: Group }) {
  switch (group.kind) {
    case "list":
      return (
        <ul>
          {group.items.map((text, n) => (
            <li key={n}>{text}</li>
          ))}
        </ul>
      );
    case "heading": {
      const Tag = `h${Math.min(4, group.level)}` as "h1";
      return <Tag>{group.text}</Tag>;
    }
    case "table":
      return (
        <table className="mv-doc-table">
          <tbody>
            {group.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    default:
      return group.kind === "paragraph" && group.text ? <p>{group.text}</p> : <p className="mv-doc-blank" aria-hidden />;
  }
}

function Blocks({ blocks }: { blocks: DocBlock[] }) {
  return (
    <>
      {groupBlocks(blocks).map((group, i) => (
        <GroupView key={i} group={group} />
      ))}
    </>
  );
}

/** An OpenDocument text or an RTF file: its words, in the reading view Markdown uses. */
export function OdtDoc({ url, name, onFail }: Source) {
  const blocks = useWorker({ op: "odt", url, name }, onFail, isArray<DocBlock>);
  if (!blocks) return loading("document");
  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-scroll">
        <article className="mv-doc-md">
          <Blocks blocks={blocks} />
        </article>
      </div>
    </div>
  );
}

export function RtfDoc({ url, name, onFail }: Source) {
  const paragraphs = useWorker({ op: "rtf", url, name }, onFail, isArray<string>);
  if (!paragraphs) return loading("document");
  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-scroll">
        <article className="mv-doc-md mv-doc-md--plain">
          <Blocks blocks={paragraphs.map((text) => ({ kind: "paragraph", text }))} />
        </article>
      </div>
    </div>
  );
}

/** An OpenDocument presentation: each slide's name and the text on it. */
export function OdpDoc({ url, name, onFail }: Source) {
  const slides = useWorker({ op: "odp", url, name }, onFail, isArray<OdfSlide>);
  if (!slides) return loading("presentation");
  if (!slides.length) return <div className="mv-doc-note">No slides in this presentation</div>;
  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-scroll">
        <div className="mv-odp">
          {slides.map((slide, i) => (
            <section key={i} className="mv-odp-slide" aria-label={`Slide ${i + 1}`}>
              <span className="mv-odp-number">{i + 1}</span>
              {slide.lines.map((line, n) => (
                <p key={n} className={n === 0 ? "mv-odp-title" : undefined}>
                  {line}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A notebook's cells: markdown as prose, code with its run count, outputs under it. */
export function NotebookDoc({ url, name, onFail }: Source) {
  const book = useWorker({ op: "ipynb", url, name }, onFail, (v) => (v && typeof v === "object" && "cells" in v ? (v as Notebook) : null));
  if (!book) return loading("notebook");
  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-scroll">
        <div className="mv-nb">
          {book.cells.map((cell, i) =>
            cell.kind === "markdown" ? (
              <article key={i} className="mv-doc-md mv-nb-md">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{cell.source}</ReactMarkdown>
              </article>
            ) : (
              <div key={i} className="mv-nb-cell">
                <span className="mv-nb-count">{cell.kind === "code" ? `[${cell.count ?? " "}]` : ""}</span>
                <div className="mv-nb-body">
                  <pre className="mv-nb-code">{cell.source}</pre>
                  {cell.outputs.map((out, n) =>
                    out.kind === "image" ? (
                      <img key={n} className="mv-nb-image" src={out.src} alt={`Output ${n + 1} of cell ${i + 1}`} />
                    ) : (
                      <pre key={n} className="mv-nb-output" data-error={out.error ? "" : undefined}>
                        {out.text}
                      </pre>
                    ),
                  )}
                </div>
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

type Chapter = { path: string; html: string };
const isBook = (v: unknown): v is EpubBook => Boolean(v && typeof v === "object" && "chapters" in v);
const isChapter = (v: unknown): v is Chapter => Boolean(v && typeof v === "object" && "html" in v);

/** One worker holds the book open, so each chapter after the first is one more round. */
function useEpub(url: string, name: string, index: number, onFail: OnFail) {
  const [book, setBook] = useState<EpubBook | null>(null);
  const [page, setPage] = useState<Chapter | null>(null);
  const client = useRef<ReturnType<typeof previewClient> | null>(null);
  useEffect(() => {
    setBook(null);
    setPage(null);
    const worker = previewClient((msg) => {
      if (msg.type === "error") return onFail(msg.message);
      const value = msg.type === "result" ? msg.value : null;
      if (isBook(value)) setBook(value);
      else if (isChapter(value)) setPage(value);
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
    if (path) client.current?.send({ op: "chapter", path });
  }, [path]);
  return { book, page: page && page.path === path ? page : null };
}

/** An EPUB book, a chapter at a time, on a white page in a sandboxed frame. */
export function EpubDoc({ url, name, onFail }: Source) {
  const [index, setIndex] = useState(0);
  const { book, page } = useEpub(url, name, index, onFail);
  if (!book) return loading("book");
  const count = book.chapters.length;
  const title = book.title || name;
  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-bar">
        <span className="mv-doc-meta mv-doc-meta--path">{title}</span>
        <div className="mv-doc-bar-end">
          <PageControls
            label={`Chapter ${index + 1} of ${count}`}
            canPrev={index > 0}
            canNext={index < count - 1}
            onPrev={() => setIndex((i) => Math.max(0, i - 1))}
            onNext={() => setIndex((i) => Math.min(count - 1, i + 1))}
          />
        </div>
      </div>
      <div className="mv-doc-scroll">
        {page ? (
          <iframe className="mv-doc-frame mv-doc-frame--page" title={`${title}, chapter ${index + 1}`} sandbox="" referrerPolicy="no-referrer" srcDoc={page.html} />
        ) : (
          loading("chapter")
        )}
      </div>
    </div>
  );
}
