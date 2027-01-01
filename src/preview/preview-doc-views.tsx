"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  File as FileIcon,
  FileText,
  Folder,
  Image as ImageIcon,
  Pencil,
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
import { PasswordPrompt } from "./preview-password.js";
import {
  FIT,
  STAGE_KEY_STEP,
  STAGE_MAX_ZOOM,
  fittedSize,
  panBy,
  stageKey,
  toggleZoom,
  wheelScale,
  zoomAround,
  zoomLabel,
  type Point,
  type Size,
  type StageView,
} from "./image-stage.js";
import { MarkupBar, MarkupLayer, useMarkup, type Markup, type MarkupDone } from "./image-markup-view.js";

type OnFail = (message: string | true) => void;

const FALLBACK_IMAGE_RE = /\.(hei[cf]|tiff?)$/i;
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

/** A set of pictures the stage steps through with the side arrows and the pager. */
export type ImageSet = {
  items: ReadonlyArray<{ url: string; name: string }>;
  index: number;
  onIndexChange: (index: number) => void;
};

/** Whether a stage had focus last: a new picture in a set takes it back. */
let stageHadFocus = false;

/**
 * The stage's zoom and pan (0.35): the point under the pointer stays put,
 * pinch and Ctrl+wheel go to 8x, a click toggles the fit and 2x, a drag
 * pans once zoomed, and + - 0 Enter Space and the arrows work from the
 * keys. The view goes back to the fit for each new picture.
 */

function useImageStage(resetKey: string, onStep: (dir: -1 | 1) => void, lockedRef: { readonly current: boolean }) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<StageView>(FIT);
  const [natural, setNatural] = useState<Size>({ width: 0, height: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const pinch = useRef<{ dist: number; mid: Point; view: StageView } | null>(null);
  const touches = useRef(new Map<number, Point>());
  const suppressClick = useRef(false);

  useEffect(() => setView(FIT), [resetKey]);
  // Stepping through a set draws a new stage. If the last one had focus,
  // this one takes it, so the arrows keep working.
  useEffect(() => {
    const el = stageRef.current;
    if (el && stageHadFocus && (!document.activeElement || document.activeElement === document.body)) el.focus({ preventScroll: true });
  }, []);

  const measure = () => {
    // The picture's own box: the stage inside its padding. A transform
    // leaves clientWidth alone.
    const el = stageRef.current?.querySelector("img") ?? stageRef.current;
    const stage = { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
    return { stage, fitted: fittedSize(natural, stage) };
  };
  /** A client point, from the stage's centre. */
  const fromCentre = (clientX: number, clientY: number): Point => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return { x: clientX - (box.left + box.width / 2), y: clientY - (box.top + box.height / 2) };
  };
  const zoomTo = (scale: number, point?: Point) => {
    const { stage, fitted } = measure();
    setView((prev) => zoomAround(prev, scale, fitted, stage, point));
  };

  // Ctrl+wheel and a trackpad pinch, which arrives as one. React's wheel
  // handler is passive and can't keep the browser from zooming the page.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.deltaY === 0) return;
      event.preventDefault();
      if (lockedRef.current) return;
      const { stage, fitted } = measure();
      const point = fromCentre(event.clientX, event.clientY);
      setView((prev) => zoomAround(prev, wheelScale(prev.scale, event.deltaY, event.deltaMode, el.clientHeight), fitted, stage, point));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    suppressClick.current = false;
    if (lockedRef.current) return;
    if (event.pointerType === "touch") {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2) {
        const [a, b] = [...touches.current.values()] as [Point, Point];
        pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: fromCentre((a.x + b.x) / 2, (a.y + b.y) / 2), view: viewRef.current };
        drag.current = null;
        return;
      }
    }
    if (viewRef.current.scale <= 1 || (event.pointerType === "mouse" && event.button !== 0)) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (lockedRef.current) return;
    if (event.pointerType === "touch") touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const { stage, fitted } = measure();
    if (pinch.current && touches.current.size === 2) {
      const [a, b] = [...touches.current.values()] as [Point, Point];
      const start = pinch.current;
      const mid = fromCentre((a.x + b.x) / 2, (a.y + b.y) / 2);
      const zoomed = zoomAround(start.view, (start.view.scale * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(1, start.dist), fitted, stage, start.mid);
      setView(panBy(zoomed, mid.x - start.mid.x, mid.y - start.mid.y, fitted, stage));
      suppressClick.current = true;
      return;
    }
    const held = drag.current;
    if (!held || held.id !== event.pointerId) return;
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    if (!held.moved && Math.hypot(dx, dy) < 3) return;
    held.moved = true;
    suppressClick.current = true;
    held.x = event.clientX;
    held.y = event.clientY;
    setView((prev) => panBy(prev, dx, dy, fitted, stage));
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    touches.current.delete(event.pointerId);
    if (touches.current.size < 2) pinch.current = null;
    if (drag.current?.id === event.pointerId) drag.current = null;
  };
  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    // A drag or a pinch ends in a click, which must not zoom.
    if (lockedRef.current || suppressClick.current || event.detail > 1) return;
    const { stage, fitted } = measure();
    const point = fromCentre(event.clientX, event.clientY);
    setView((prev) => toggleZoom(prev, fitted, stage, point));
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (lockedRef.current || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    const { stage, fitted } = measure();
    const result = stageKey(event.key, viewRef.current, fitted, stage);
    if (!result) return;
    event.preventDefault();
    if ("step" in result) onStep(result.step);
    else if (!(event.repeat && (event.key === "Enter" || event.key === " "))) setView(result.view);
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
function ZoomBar({
  view,
  stage,
  set,
  step,
  onMarkUp,
}: {
  view: StageView;
  stage: Pick<ReturnType<typeof useImageStage>, "zoomIn" | "zoomOut" | "toggle">;
  set?: ImageSet;
  step: (dir: -1 | 1) => void;
  onMarkUp?: () => void;
}) {
  const zoomed = view.scale > 1;
  const count = set?.items.length ?? 0;
  return (
    <>
      {set && count > 1 ? (
        <span className="mv-doc-pager">
          <button type="button" className="mv-doc-btn" aria-label="Previous image" onClick={() => step(-1)} disabled={set.index <= 0}>
            <ChevronLeft aria-hidden />
          </button>
          <span className="mv-doc-pager-label">
            {set.index + 1} of {count}
          </span>
          <button type="button" className="mv-doc-btn" aria-label="Next image" onClick={() => step(1)} disabled={set.index >= count - 1}>
            <ChevronRight aria-hidden />
          </button>
        </span>
      ) : null}
      <button type="button" className="mv-doc-btn" aria-label="Zoom out" onClick={stage.zoomOut} disabled={!zoomed}>
        <ZoomOut aria-hidden />
      </button>
      <button type="button" className="mv-doc-btn mv-doc-btn--label" aria-label={zoomed ? "Fit to window" : "Zoom to 200%"} onClick={stage.toggle}>
        {zoomLabel(view)}
      </button>
      <button type="button" className="mv-doc-btn" aria-label="Zoom in" onClick={stage.zoomIn} disabled={view.scale >= STAGE_MAX_ZOOM}>
        <ZoomIn aria-hidden />
      </button>
      {onMarkUp ? (
        <>
          <span className="mv-doc-sep" aria-hidden />
          <button type="button" className="mv-doc-btn mv-doc-btn--fill mv-doc-btn--label" onClick={onMarkUp}>
            <Pencil aria-hidden />
            Mark up
          </button>
        </>
      ) : null}
    </>
  );
}

/** What the image preview takes for markup (0.43). */
export type ImageMarkup = {
  /** Shows Mark up in the bar and is handed the marked copy on Done. Left out, there is no Mark up. */
  onMarkupDone?: MarkupDone;
  /** Told when markup starts and ends, so an app can hide its own file steps while drawing. */
  onMarkingChange?: (marking: boolean) => void;
};

/**
 * The image preview: a stage that zooms where you point, with the lazy
 * worker decode for HEIC and TIFF when the browser can't draw one. With a
 * `set`, the side arrows and the pager step through its pictures. With
 * `onMarkupDone`, Mark up swaps the bar for the markup tools.
 */
export function ImageDoc({
  url,
  name,
  onFail,
  set,
  onMarkupDone,
  onMarkingChange,
}: { url: string; name: string; onFail: OnFail; set?: ImageSet } & ImageMarkup) {
  const { src, decoding, handleError } = useImageFallback(url, name, onFail);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const count = set?.items.length ?? 0;
  // While marking up, the stage holds still: no zoom, no pan, no steps.
  const locked = useRef(false);
  const step = (dir: -1 | 1) => {
    if (!set || count < 2 || locked.current) return;
    const next = set.index + dir;
    if (next >= 0 && next < count) set.onIndexChange(next);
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

  return (
    <div className="mv-doc mv-doc--image" data-marking={markup.marking ? "" : undefined} onKeyDown={markup.onKeyDown}>
      <div className="mv-doc-bar" role="toolbar" aria-label={markup.marking ? "Markup" : "Image zoom"}>
        {markup.marking ? (
          <MarkupBar markup={markup} />
        ) : (
          <ZoomBar
            view={view}
            stage={stage}
            set={set}
            step={step}
            onMarkUp={
              canMark
                ? () => {
                    // Markup draws on the fitted picture, so it starts at the fit.
                    stage.fit();
                    markup.start();
                  }
                : undefined
            }
          />
        )}
      </div>
      <ImageStage stage={stage} markup={markup} name={name} src={src} decoding={decoding} onError={handleError} imageRef={imageRef} />
    </div>
  );
}

const STAGE_HINT = {
  zoom: "Click to zoom in or back to fit. Pinch or Ctrl+scroll to zoom, drag to pan. Plus and minus zoom, 0 fits.",
  markup: "Draw with the pointer. D, A, T and E pick a tool, Enter keeps a marked copy, Escape leaves without one.",
};

/** The stage: the picture, moved and scaled by the view, and the ink layer over it while marking. */
function ImageStage({
  stage,
  markup,
  name,
  src,
  decoding,
  onError,
  imageRef,
}: {
  stage: ReturnType<typeof useImageStage>;
  markup: Markup;
  name: string;
  src: string;
  decoding: boolean;
  onError: () => void;
  imageRef: RefObject<HTMLImageElement | null>;
}) {
  const { view } = stage;
  const zoomed = view.scale > 1;
  const mode = markup.marking ? "markup" : "zoom";
  return (
    <div
      ref={stage.stageRef}
      className="mv-img-stage"
      role="region"
      tabIndex={0}
      aria-label={`${name}, ${markup.marking ? "marking up" : "zoomable image"}`}
      aria-description={STAGE_HINT[mode]}
      data-zoomed={zoomed ? "" : undefined}
      data-dragging={stage.dragging ? "" : undefined}
      {...stage.handlers}
    >
      {decoding ? (
        <div className="mv-doc-note">Decoding image…</div>
      ) : (
        <>
          {/* Same-origin, signed, or decoded blob URL, which next/image cannot optimize. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imageRef}
            className="mv-doc-img"
            src={src}
            alt={name}
            draggable={false}
            onError={onError}
            onLoad={(event) => stage.setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            style={zoomed ? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` } : undefined}
          />
          {markup.marking ? <MarkupLayer markup={markup} natural={stage.natural} imageRef={imageRef} /> : null}
        </>
      )}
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

export function PageControls({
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
 * The worker round for an Office file (0.36): asks for the result, and for
 * a password when the file is locked. `unlock` sends only the password, as
 * the worker kept the bytes it fetched.
 */
function useOfficeResult<T>(op: "docx" | "xlsx" | "pptx", url: string, name: string, onFail: OnFail, accept: (value: unknown) => T | null) {
  const [value, setValue] = useState<T | null>(null);
  const [lock, setLock] = useState<{ incorrect: boolean } | null>(null);
  const client = useRef<ReturnType<typeof previewClient> | null>(null);
  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  useEffect(() => {
    setValue(null);
    setLock(null);
    const worker = previewClient((msg) => {
      if (msg.type === "password") setLock({ incorrect: msg.incorrect });
      else if (msg.type === "result") {
        const next = acceptRef.current(msg.value);
        if (next === null) return;
        setValue(next);
        worker.close();
      } else if (msg.type === "error") {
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

  const unlock = useCallback((password: string) => {
    setLock(null);
    client.current?.send({ op: "unlock", password });
  }, []);
  const prompt = lock ? (
    <div className="mv-doc mv-doc--structured">
      <PasswordPrompt incorrect={lock.incorrect} onSubmit={unlock} />
    </div>
  ) : null;
  return { value, prompt };
}

/**
 * Word (.docx) preview: fetches bounded bytes in the worker and renders Word
 * pages into calm Dalin #1c1c1c chrome with docx-preview.
 */
export function DocxDoc({ url, name, onFail }: { url: string; name: string; onFail: OnFail }) {
  const { value: blob, prompt } = useOfficeResult("docx", url, name, onFail, (v) => (v instanceof Blob ? v : null));
  const hostRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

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

  if (prompt) return prompt;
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
  const { value: sheets, prompt } = useOfficeResult("xlsx", url, name, onFail, (v) => (Array.isArray(v) ? (v as Sheet[]) : null));
  if (prompt) return prompt;
  if (!sheets) return <div className="mv-doc-note">Loading spreadsheet…</div>;
  return <SheetsView sheets={sheets} />;
}

/**
 * Tabs of tables, a page of rows at a time: an Excel or OpenDocument
 * workbook, or a database's tables (0.37). `headers` names a tab's
 * columns; left out, they are Excel's letters. `note` is a line for a tab
 * whose table couldn't be read whole.
 */
export function SheetsView({
  sheets,
  headers,
  notes,
  empty = "No sheets in this workbook",
  label = "Sheets",
}: {
  sheets: Sheet[];
  headers?: (index: number) => string[];
  notes?: (index: number) => string | undefined;
  empty?: string;
  label?: string;
}) {
  const [active, setActive] = useState(0);
  const [start, setStart] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  if (sheets.length === 0) return <div className="mv-doc-note">{empty}</div>;

  const index = Math.min(active, sheets.length - 1);
  const sheet = sheets[index]!;
  const names = headers?.(index);
  const note = notes?.(index);
  const totalRows = sheet.rows.length;
  const pageRows = sheet.rows.slice(start, start + PAGE_ROWS);
  const rangeEnd = Math.min(totalRows, start + PAGE_ROWS);

  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-bar">
        <div className="mv-doc-tabs" role="tablist" aria-label={label}>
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

      {note ? <div className="mv-doc-note mv-doc-note--inline">{note}</div> : null}
      <div className="mv-doc-scroll" ref={scrollRef}>
        <table className="mv-doc-table">
          <thead>
            <tr>
              <th className="mv-doc-rn" aria-label="Row" />
              {Array.from({ length: sheet.columns }, (_, c) => (
                <th key={c}>{names?.[c] ?? excelColumnLabel(c)}</th>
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
  const { value: slides, prompt } = useOfficeResult("pptx", url, name, onFail, (v) => (Array.isArray(v) ? (v as Slide[]) : null));
  const [index, setIndex] = useState(0);
  const stageRef = useRef<HTMLDivElement | null>(null);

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

  if (prompt) return prompt;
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

function useZipWorker(url: string, name: string, onFail: OnFail, op: "zip" | "tar") {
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
    client.send({ op, url, name });
    return () => {
      client.close();
      if (clientRef.current === client) clientRef.current = null;
      setMember((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
    };
  }, [url, name, onFail, op]);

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
/** A file opened from inside an archive, with the way back to its folder. */
function OpenedMember({ member, onBack, render }: { member: OpenMember; onBack: () => void; render: (member: OpenMember) => ReactNode }) {
  return (
    <div className="mv-doc mv-doc--structured">
      <div className="mv-doc-bar">
        <button type="button" className="mv-doc-btn mv-doc-btn--back" onClick={onBack}>
          <ArrowLeft aria-hidden />
          <span>Back</span>
        </button>
        <span className="mv-doc-meta mv-doc-meta--path">{member.name.split("/").pop() ?? member.name}</span>
      </div>
      <div className="mv-doc-member-stage">{render(member)}</div>
    </div>
  );
}

export function ZipDoc({
  url,
  name,
  onFail,
  renderMember,
  op,
}: {
  /** "tar" reads a .tar, .tar.gz, .tgz or lone .gz (0.37). */
  op: "zip" | "tar";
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
    op,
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

  if (member) return <OpenedMember member={member} onBack={closeMember} render={renderMember} />;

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
