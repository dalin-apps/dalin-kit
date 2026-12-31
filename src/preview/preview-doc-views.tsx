"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  File as FileIcon,
  FileText,
  Folder,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { formatBytes, formatDateTime, MidName } from "./format.js";
import { previewKind, type PreviewKind } from "./preview-kind.js";

import { previewClient } from "./preview-client.js";
import {
  archiveChildren,
  PAGE_ROWS,
  type ArchiveEntry,
  type Sheet,
  type Slide,
  type TextPage,
} from "./preview-data.js";
import { PreviewSelectionBar } from "./preview-selection-bar.js";

type OnFail = (message: string | true) => void;

const FALLBACK_IMAGE_RE = /\.(hei[cf]|tiff?)$/i;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
}

function pinchDistance(touches: ReactTouchEvent["touches"]): number {
  const dx = touches[0]!.clientX - touches[1]!.clientX;
  const dy = touches[0]!.clientY - touches[1]!.clientY;
  return Math.hypot(dx, dy);
}

function useImageFallback(url: string, name: string, onFail: OnFail) {
  const [src, setSrc] = useState(url);
  const [decoding, setDecoding] = useState(false);
  const triedRef = useRef(false);
  const decodedUrl = useRef<string | null>(null);
  const workerRef = useRef<ReturnType<typeof previewClient> | null>(null);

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
        if (decodedUrl.current) URL.revokeObjectURL(decodedUrl.current);
        const next = URL.createObjectURL(msg.value);
        decodedUrl.current = next;
        setSrc(next);
        setDecoding(false);
      } else if (msg.type === "error") {
        setDecoding(false);
        onFail(msg.message);
      } else {
        return;
      }
      client.close();
      if (workerRef.current === client) workerRef.current = null;
    });
    workerRef.current = client;
    client.send({ op: "image", url, name });
  };

  return { src, decoding, handleError };
}

function useImageZoom(resetKey: string) {
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const pinchRef = useRef<{ dist: number; start: number } | null>(null);

  useEffect(() => {
    setZoom("fit");
  }, [resetKey]);

  const stepZoom = (delta: number) => setZoom((prev) => clampZoom((prev === "fit" ? 1 : prev) + delta));
  const toggleFit = () => setZoom((prev) => (prev === "fit" ? 1 : "fit"));
  const onWheel = (e: ReactWheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoom((prev) => clampZoom((prev === "fit" ? 1 : prev) * factor));
  };
  const onTouchStart = (e: ReactTouchEvent) => {
    if (e.touches.length === 2) {
      pinchRef.current = { dist: pinchDistance(e.touches), start: zoom === "fit" ? 1 : zoom };
    }
  };
  const onTouchMove = (e: ReactTouchEvent) => {
    if (e.touches.length !== 2 || !pinchRef.current) return;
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
export function ImageDoc({ url, name, onFail }: { url: string; name: string; onFail: OnFail }) {
  const { src, decoding, handleError } = useImageFallback(url, name, onFail);
  const { zoom, stepZoom, toggleFit, onWheel, onTouchStart, onTouchMove, onTouchEnd } = useImageZoom(url);
  const zoomLabel = zoom === "fit" ? "Fit" : `${Math.round(zoom * 100)}%`;

  return (
    <div
      className="mv-doc mv-doc--image"
      onWheel={onWheel}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <div className="mv-doc-bar" role="toolbar" aria-label="Image zoom">
        <button
          type="button"
          className="mv-doc-btn"
          aria-label="Zoom out"
          onClick={() => stepZoom(-0.25)}
          disabled={zoom !== "fit" && zoom <= MIN_ZOOM}
        >
          <ZoomOut aria-hidden />
        </button>
        <button
          type="button"
          className="mv-doc-btn mv-doc-btn--label"
          aria-label={zoom === "fit" ? "Actual size (100%)" : "Fit to window"}
          onClick={toggleFit}
        >
          {zoomLabel}
        </button>
        <button
          type="button"
          className="mv-doc-btn"
          aria-label="Zoom in"
          onClick={() => stepZoom(0.25)}
          disabled={zoom !== "fit" && zoom >= MAX_ZOOM}
        >
          <ZoomIn aria-hidden />
        </button>
      </div>
      <div className={zoom === "fit" ? "mv-img-wrap is-fit" : "mv-img-wrap is-zoomed"}>
        {decoding ? (
          <div className="mv-doc-note">Decoding image…</div>
        ) : (
          // Same-origin, signed, or decoded blob URL, which next/image cannot optimize.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="mv-doc-img"
            src={src}
            alt={name}
            onError={handleError}
            style={
              zoom === "fit"
                ? undefined
                : { width: "auto", height: "auto", maxWidth: "none", maxHeight: "none", transform: `scale(${zoom})`, transformOrigin: "top left" }
            }
          />
        )}
      </div>
    </div>
  );
}

function formatTextMeta(kind: "text" | "csv" | "markdown", isMarkdownView: boolean, page: TextPage): string {
  const parts: string[] = [];
  if (kind === "csv") {
    const rowWord = page.count === 1 ? "row" : "rows";
    const colWord = page.columns === 1 ? "column" : "columns";
    parts.push(`${page.count.toLocaleString()} ${rowWord} · ${page.columns.toLocaleString()} ${colWord}`);
  } else if (isMarkdownView) {
    parts.push("Markdown");
  } else {
    parts.push(`${page.count.toLocaleString()} ${page.count === 1 ? "line" : "lines"}`);
  }
  if (page.loading) parts.push("Loading…");
  if (page.cut) parts.push(isMarkdownView ? "Showing the first 1 MB" : "Showing the first 16 MB");
  return parts.join(" · ");
}

function TextDocBody({
  kind,
  isMarkdownView,
  page,
}: {
  kind: "text" | "csv" | "markdown";
  isMarkdownView: boolean;
  page: TextPage;
}) {
  if (isMarkdownView) {
    return (
      <article className="mv-doc-md">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{page.markdown ?? ""}</ReactMarkdown>
      </article>
    );
  }
  if (kind === "csv") {
    return <CsvTable rows={page.rows} start={page.start} columns={page.columns} />;
  }
  return (
    <pre className="mv-doc-text mv-doc-lines">
      {page.lines.map((line, i) => (
        <span key={page.start + i} className="mv-doc-line">
          <span className="mv-doc-lineno" aria-hidden>
            {page.start + i + 1}
          </span>
          <span className="mv-doc-linetxt">{line}</span>
        </span>
      ))}
    </pre>
  );
}

/**
 * Worker-backed large text, CSV/TSV, and Markdown preview.
 * Streams the first 16 KiB for instant paint, pages long files in 160-row
 * windows, and mounts a clip-aware SelectionToolbar for copying quotes.
 */
export function TextCsvMarkdownDoc({
  kind,
  url,
  name,
  onFail,
}: {
  kind: "text" | "csv" | "markdown";
  url: string;
  name: string;
  onFail: OnFail;
}) {
  const [page, setPage] = useState<TextPage | null>(null);
  const [sourceMode, setSourceMode] = useState(kind !== "markdown");
  const clientRef = useRef<ReturnType<typeof previewClient> | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPage(null);
    setSourceMode(kind !== "markdown");
    const client = previewClient((msg) => {
      if (msg.type === "text") setPage(msg.page);
      else if (msg.type === "error") onFail(msg.message);
    });
    clientRef.current = client;
    client.send({ op: "text", url, name });
    return () => {
      client.close();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, [kind, url, name, onFail]);

  const goPage = (nextStart: number) => {
    clientRef.current?.send({ op: "page", start: Math.max(0, nextStart) });
    contentRef.current?.scrollTo({ top: 0 });
  };

  if (!page) return <div className="mv-doc-note">Loading…</div>;

  const isMarkdownView = kind === "markdown" && !sourceMode;
  const totalPages = Math.max(1, Math.ceil(page.count / PAGE_ROWS));
  const currentPage = Math.floor(page.start / PAGE_ROWS) + 1;
  const rangeEnd = Math.min(page.count, page.start + PAGE_ROWS);

  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-bar">
        <span className="mv-doc-meta">{formatTextMeta(kind, isMarkdownView, page)}</span>
        <div className="mv-doc-bar-end">
          {kind === "markdown" && (
            <button
              type="button"
              className={sourceMode ? "mv-doc-btn mv-doc-btn--label is-active" : "mv-doc-btn mv-doc-btn--label"}
              aria-pressed={sourceMode}
              onClick={() => setSourceMode((v) => !v)}
            >
              Source
            </button>
          )}
          {!isMarkdownView && totalPages > 1 && (
            <PageControls
              label={`${(page.start + 1).toLocaleString()}-${rangeEnd.toLocaleString()}`}
              canPrev={page.start > 0}
              canNext={page.start + PAGE_ROWS < page.count}
              onPrev={() => goPage(page.start - PAGE_ROWS)}
              onNext={() => goPage(page.start + PAGE_ROWS)}
              pageHint={`Page ${currentPage} of ${totalPages}`}
            />
          )}
        </div>
      </div>

      <div className="mv-doc-scroll" ref={contentRef}>
        <TextDocBody kind={kind} isMarkdownView={isMarkdownView} page={page} />
        {page.cut && (
          <div className="mv-doc-note mv-doc-note--end">
            {isMarkdownView ? "Showing the first 1 MB" : "Showing the first 16 MB"}
          </div>
        )}
      </div>
      <PreviewSelectionBar containerRef={contentRef} />
    </div>
  );
}

function CsvTable({ rows, start, columns }: { rows: string[][]; start: number; columns: number }) {
  const header = start === 0 && rows.length > 0 ? rows[0] : null;
  const body = header ? rows.slice(1) : rows;
  const colCount = Math.max(columns, header?.length ?? 0);
  return (
    <table className="mv-doc-table">
      {header && (
        <thead>
          <tr>
            <th className="mv-doc-rn" aria-label="Row" />
            {Array.from({ length: colCount }, (_, c) => (
              <th key={c}>{header[c] ?? ""}</th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {body.map((row, r) => (
          <tr key={start + r}>
            <td className="mv-doc-rn">{start + (header ? r + 2 : r + 1)}</td>
            {Array.from({ length: colCount }, (_, c) => (
              <td key={c}>{row[c] ?? ""}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PageControls({
  label,
  canPrev,
  canNext,
  onPrev,
  onNext,
  pageHint,
}: {
  label: string;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  pageHint?: string;
}) {
  return (
    <span className="mv-doc-pager" title={pageHint}>
      <button type="button" className="mv-doc-btn" aria-label="Previous page" disabled={!canPrev} onClick={onPrev}>
        <ChevronLeft aria-hidden />
      </button>
      <span className="mv-doc-pager-label">{label}</span>
      <button type="button" className="mv-doc-btn" aria-label="Next page" disabled={!canNext} onClick={onNext}>
        <ChevronRight aria-hidden />
      </button>
    </span>
  );
}

/**
 * Word (.docx) preview: fetches bounded bytes in the worker and renders Word
 * pages into calm Dalin #1c1c1c chrome with docx-preview.
 */
export function DocxDoc({ url, name, onFail }: { url: string; name: string; onFail: OnFail }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setBlob(null);
    const client = previewClient((msg) => {
      if (msg.type === "result" && msg.value instanceof Blob) {
        setBlob(msg.value);
        client.close();
      } else if (msg.type === "error") {
        client.close();
        onFail(msg.message);
      }
    });
    client.send({ op: "docx", url, name });
    return () => client.close();
  }, [url, name, onFail]);

  useEffect(() => {
    const container = hostRef.current;
    if (!blob || !container) return;
    let alive = true;
    container.innerHTML = "";
    import("docx-preview")
      .then(({ renderAsync }) => {
        if (!alive) return;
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
        if (alive) onFail("Couldn't render this document");
      });
    return () => {
      alive = false;
      container.innerHTML = "";
    };
  }, [blob, onFail]);

  return (
    <div className="mv-doc mv-doc--structured">
      {!blob && <div className="mv-doc-note">Loading document…</div>}
      <div className="mv-doc-scroll mv-doc-scroll--docx" ref={scrollRef}>
        <div ref={hostRef} className="mv-docx-host" />
      </div>
      <PreviewSelectionBar containerRef={scrollRef} />
    </div>
  );
}

/** Excel column letters: 0 -> A, 25 -> Z, 26 -> AA. */
export function excelColumnLabel(index: number): string {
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
export function XlsxDoc({ url, name, onFail }: { url: string; name: string; onFail: OnFail }) {
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [active, setActive] = useState(0);
  const [start, setStart] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSheets(null);
    setActive(0);
    setStart(0);
    const client = previewClient((msg) => {
      if (msg.type === "result" && Array.isArray(msg.value)) {
        setSheets(msg.value as Sheet[]);
        client.close();
      } else if (msg.type === "error") {
        client.close();
        onFail(msg.message);
      }
    });
    client.send({ op: "xlsx", url, name });
    return () => client.close();
  }, [url, name, onFail]);

  if (!sheets) return <div className="mv-doc-note">Loading spreadsheet…</div>;
  if (sheets.length === 0) return <div className="mv-doc-note">No sheets in this workbook</div>;

  const sheet = sheets[Math.min(active, sheets.length - 1)]!;
  const totalRows = sheet.rows.length;
  const pageRows = sheet.rows.slice(start, start + PAGE_ROWS);
  const rangeEnd = Math.min(totalRows, start + PAGE_ROWS);

  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-bar">
        <div className="mv-doc-tabs" role="tablist" aria-label="Sheets">
          {sheets.map((s, i) => (
            <button
              key={s.name + i}
              type="button"
              role="tab"
              aria-selected={i === active}
              className={i === active ? "mv-doc-tab is-active" : "mv-doc-tab"}
              onClick={() => {
                setActive(i);
                setStart(0);
                scrollRef.current?.scrollTo({ top: 0, left: 0 });
              }}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div className="mv-doc-bar-end">
          <span className="mv-doc-meta">
            {totalRows.toLocaleString()} {totalRows === 1 ? "row" : "rows"} · {sheet.columns.toLocaleString()}{" "}
            {sheet.columns === 1 ? "column" : "columns"}
          </span>
          {totalRows > PAGE_ROWS && (
            <PageControls
              label={`${(start + 1).toLocaleString()}-${rangeEnd.toLocaleString()}`}
              canPrev={start > 0}
              canNext={start + PAGE_ROWS < totalRows}
              onPrev={() => {
                setStart((s) => Math.max(0, s - PAGE_ROWS));
                scrollRef.current?.scrollTo({ top: 0 });
              }}
              onNext={() => {
                setStart((s) => s + PAGE_ROWS);
                scrollRef.current?.scrollTo({ top: 0 });
              }}
            />
          )}
        </div>
      </div>

      <div className="mv-doc-scroll" ref={scrollRef}>
        <table className="mv-doc-table">
          <thead>
            <tr>
              <th className="mv-doc-rn" aria-label="Row" />
              {Array.from({ length: sheet.columns }, (_, c) => (
                <th key={c}>{excelColumnLabel(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row, r) => (
              <tr key={start + r}>
                <td className="mv-doc-rn">{start + r + 1}</td>
                {Array.from({ length: sheet.columns }, (_, c) => (
                  <td key={c}>{row[c] ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PreviewSelectionBar containerRef={scrollRef} />
    </div>
  );
}

/**
 * Presentation (.pptx) preview with slide navigation and clean blob URL cleanup
 * for embedded slide images.
 */
export function PptxDoc({ url, name, onFail }: { url: string; name: string; onFail: OnFail }) {
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [index, setIndex] = useState(0);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSlides(null);
    setIndex(0);
    const client = previewClient((msg) => {
      if (msg.type === "result" && Array.isArray(msg.value)) {
        setSlides(msg.value as Slide[]);
        client.close();
      } else if (msg.type === "error") {
        client.close();
        onFail(msg.message);
      }
    });
    client.send({ op: "pptx", url, name });
    return () => client.close();
  }, [url, name, onFail]);

  const slide = slides?.[Math.min(index, Math.max(0, (slides?.length ?? 1) - 1))] ?? null;

  const imageUrls = useMemo(() => {
    if (!slide) return new Map<number, string>();
    const map = new Map<number, string>();
    slide.shapes.forEach((shape, i) => {
      if (shape.image) map.set(i, URL.createObjectURL(shape.image));
    });
    return map;
  }, [slide]);

  useEffect(() => {
    return () => {
      for (const blobUrl of imageUrls.values()) URL.revokeObjectURL(blobUrl);
    };
  }, [imageUrls]);

  if (!slides) return <div className="mv-doc-note">Loading presentation…</div>;
  if (!slide) return <div className="mv-doc-note">No slides in this presentation</div>;

  const ratio = slide.width > 0 && slide.height > 0 ? slide.width / slide.height : 16 / 9;

  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-bar">
        <span className="mv-doc-meta">
          Slide {index + 1} of {slides.length}
        </span>
        {slides.length > 1 && (
          <div className="mv-doc-bar-end">
            <PageControls
              label={`${index + 1} / ${slides.length}`}
              canPrev={index > 0}
              canNext={index < slides.length - 1}
              onPrev={() => setIndex((i) => Math.max(0, i - 1))}
              onNext={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
            />
          </div>
        )}
      </div>

      <div className="mv-doc-scroll mv-doc-scroll--slide" ref={stageRef}>
        <div className="mv-slide" style={{ aspectRatio: `${ratio}` }}>
          {slide.shapes.map((shape, i) => {
            const left = `${(shape.x / Math.max(1, slide.width)) * 100}%`;
            const top = `${(shape.y / Math.max(1, slide.height)) * 100}%`;
            const width = `${(shape.width / Math.max(1, slide.width)) * 100}%`;
            const height = `${(shape.height / Math.max(1, slide.height)) * 100}%`;
            const imgUrl = imageUrls.get(i);
            return (
              <div key={i} className="mv-slide-shape" style={{ left, top, width, height }}>
                {imgUrl ? (
                  // Decoded embedded slide image blob URL.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imgUrl} alt="" className="mv-slide-img" />
                ) : shape.text ? (
                  <div
                    className="mv-slide-text"
                    style={{ fontSize: `clamp(11px, ${Math.max(12, Math.min(48, shape.size ?? 18)) * 0.085}vw, ${Math.max(12, Math.min(44, shape.size ?? 18))}px)` }}
                  >
                    {shape.text}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <PreviewSelectionBar containerRef={stageRef} />
    </div>
  );
}

type OpenMember = { name: string; kind: PreviewKind; url: string };

const INLINE_MEMBER_KINDS = new Set<PreviewKind>(["text", "markdown", "csv", "image", "pdf"]);

function entryBaseName(entry: ArchiveEntry, folder: string): string {
  const rel = entry.name.slice(folder.length);
  return entry.dir ? rel.replace(/\/$/, "") : rel;
}

function parentFolder(folder: string): string {
  const trimmed = folder.replace(/\/$/, "");
  const slash = trimmed.lastIndexOf("/");
  return slash >= 0 ? trimmed.slice(0, slash + 1) : "";
}

function zipEntryIcon(dir: boolean, kind: PreviewKind | null) {
  if (dir) return Folder;
  if (kind === "image") return ImageIcon;
  if (kind === "text" || kind === "markdown" || kind === "csv") return FileText;
  return FileIcon;
}

function ZipEntryRow({
  entry,
  folder,
  onStepFolder,
  onOpenMember,
}: {
  entry: ArchiveEntry;
  folder: string;
  onStepFolder: (next: string) => void;
  onOpenMember: (entry: ArchiveEntry) => void;
}) {
  const label = entryBaseName(entry, folder);
  const kind = entry.dir ? null : previewKind(label, null);
  const previewable = Boolean(entry.dir || (kind && INLINE_MEMBER_KINDS.has(kind)));
  const Icon = zipEntryIcon(entry.dir, kind);
  return (
    <button
      type="button"
      role="listitem"
      className={previewable ? "mv-zip-row is-interactive" : "mv-zip-row"}
      disabled={!previewable}
      onClick={() => (entry.dir ? onStepFolder(entry.name) : onOpenMember(entry))}
    >
      <span className="mv-zip-name">
        <Icon aria-hidden className="mv-zip-ico" />
        <MidName name={label} file={!entry.dir} />
      </span>
      <span className="mv-zip-num">{entry.dir ? "-" : formatBytes(entry.size)}</span>
      <span className="mv-zip-mod">{entry.modified ? formatDateTime(entry.modified) : "-"}</span>
    </button>
  );
}

function ZipMemberList({
  items,
  folder,
  onStepFolder,
  onOpenMember,
}: {
  items: ArchiveEntry[];
  folder: string;
  onStepFolder: (next: string) => void;
  onOpenMember: (entry: ArchiveEntry) => void;
}) {
  if (items.length === 0) return <div className="mv-doc-note">Empty folder</div>;
  return (
    <div className="mv-zip-list" role="list" aria-label="Archive contents">
      <div className="mv-zip-head" aria-hidden>
        <span>Name</span>
        <span className="mv-zip-num">Size</span>
        <span>Modified</span>
      </div>
      {items.map((entry) => (
        <ZipEntryRow
          key={entry.name}
          entry={entry}
          folder={folder}
          onStepFolder={onStepFolder}
          onOpenMember={onOpenMember}
        />
      ))}
    </div>
  );
}

function isMemberBlob(value: unknown): value is { name: string; blob: Blob } {
  return Boolean(value && typeof value === "object" && "blob" in value && "name" in value);
}

function useZipWorker(url: string, name: string, onFail: OnFail) {
  const [entries, setEntries] = useState<ArchiveEntry[] | null>(null);
  const [member, setMember] = useState<OpenMember | null>(null);
  const [memberLoading, setMemberLoading] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const clientRef = useRef<ReturnType<typeof previewClient> | null>(null);

  useEffect(() => {
    setEntries(null);
    setMember(null);
    setMemberLoading(false);
    setMemberError(null);

    const client = previewClient((msg) => {
      if (msg.type === "result" && Array.isArray(msg.value)) {
        setEntries(msg.value as ArchiveEntry[]);
        return;
      }
      if (msg.type === "result" && isMemberBlob(msg.value)) {
        const got = msg.value;
        const kind = previewKind(got.name, null) ?? "text";
        const nextUrl = URL.createObjectURL(got.blob);
        setMember((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return { name: got.name, kind, url: nextUrl };
        });
        setMemberLoading(false);
        return;
      }
      if (msg.type === "error") {
        setMemberLoading((wasLoading) => {
          if (wasLoading) setMemberError(msg.message);
          else onFail(msg.message);
          return false;
        });
      }
    });
    clientRef.current = client;
    client.send({ op: "zip", url, name });
    return () => {
      client.close();
      if (clientRef.current === client) clientRef.current = null;
      setMember((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
    };
  }, [url, name, onFail]);

  const requestMember = (entryName: string) => {
    setMemberError(null);
    setMemberLoading(true);
    clientRef.current?.send({ op: "member", name: entryName });
  };

  const closeMember = () => {
    setMember((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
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
export function ZipDoc({
  url,
  name,
  onFail,
  renderMember,
}: {
  url: string;
  name: string;
  onFail: OnFail;
  renderMember: (member: OpenMember) => ReactNode;
}) {
  const [folder, setFolder] = useState("");
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const scrollByFolder = useRef(new Map<string, number>());
  const { entries, member, memberLoading, memberError, setMemberError, requestMember, closeMember } = useZipWorker(
    url,
    name,
    onFail,
  );

  useEffect(() => {
    setFolder("");
    scrollByFolder.current.clear();
  }, [url, name]);

  useLayoutEffect(() => {
    if (member || !scrollerRef.current) return;
    scrollerRef.current.scrollTop = scrollByFolder.current.get(folder) ?? 0;
  }, [folder, member]);

  const items = useMemo(() => (entries ? archiveChildren(entries, folder) : []), [entries, folder]);

  const saveScroll = () => {
    if (scrollerRef.current) scrollByFolder.current.set(folder, scrollerRef.current.scrollTop);
  };

  const stepIntoFolder = (nextFolder: string) => {
    saveScroll();
    setMemberError(null);
    setFolder(nextFolder);
  };

  const openMember = (entry: ArchiveEntry) => {
    const kind = previewKind(entryBaseName(entry, folder), null);
    if (!kind || !INLINE_MEMBER_KINDS.has(kind)) return;
    saveScroll();
    requestMember(entry.name);
  };

  if (!entries) return <div className="mv-doc-note">Loading archive…</div>;

  if (member) {
    const label = member.name.split("/").pop() ?? member.name;
    return (
      <div className="mv-doc mv-doc--structured">
        <div className="mv-doc-bar">
          <button type="button" className="mv-doc-btn mv-doc-btn--back" onClick={closeMember}>
            <ArrowLeft aria-hidden />
            <span>Back</span>
          </button>
          <span className="mv-doc-meta mv-doc-meta--path">{label}</span>
        </div>
        <div className="mv-doc-member-stage">{renderMember(member)}</div>
      </div>
    );
  }

  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-bar">
        {folder ? (
          <button type="button" className="mv-doc-btn mv-doc-btn--back" onClick={() => setFolder(parentFolder)}>
            <ArrowLeft aria-hidden />
            <span>Back</span>
          </button>
        ) : null}
        <span className="mv-doc-meta mv-doc-meta--path">{folder || "Archive root"}</span>
        <span className="mv-doc-bar-end mv-doc-meta">
          {items.length.toLocaleString()} {items.length === 1 ? "item" : "items"}
        </span>
      </div>

      {memberLoading && <div className="mv-doc-status">Opening member…</div>}
      {memberError && <div className="mv-doc-status">{memberError}</div>}

      <div className="mv-doc-scroll" ref={scrollerRef}>
        <ZipMemberList items={items} folder={folder} onStepFolder={stepIntoFolder} onOpenMember={openMember} />
      </div>
    </div>
  );
}
