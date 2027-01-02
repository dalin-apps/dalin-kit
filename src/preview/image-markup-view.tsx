"use client";
/**
 * Markup on the image stage (0.43): the bar's tools, the ink layer over the
 * picture and the field a label is typed in. The picture's natural pixels
 * are the layer's coordinates, so a mark is where it was drawn at any size.
 *
 * A stroke paints straight into the SVG as the pointer moves, so drawing
 * never re-renders the page, and becomes a mark when the pointer lifts.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { Eraser, MoveUpRight, Pencil, Type, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { createSurface, flattenMarkup, labelFont, type FlattenInput } from "./image-flatten.js";
import {
  MARKUP_ERASE_PX,
  MARKUP_INKS,
  MARKUP_LABEL_OUTLINE,
  MARKUP_LABEL_PX,
  MARKUP_LABEL_WEIGHT,
  MARKUP_STROKE_PX,
  MARKUP_TOOLS,
  arrowMark,
  markAt,
  markupKey,
  placeLabel,
  strokePath,
  textDirection,
  type LabelMetrics,
  type Mark,
  type MarkupKey,
  type MarkupTool,
  type StrokeMark,
  type TextMark,
} from "./image-markup.js";
import { fittedSize, type Point, type Size } from "./image-stage.js";

/** What the app is told of a marked copy, beside its bytes. */
export type MarkupCopy = {
  /** The copy's name: "Chapel stage marked.jpg". */
  name: string;
  /** The type it was written in: a JPEG or WebP stays one, anything else is a PNG. */
  type: string;
  width: number;
  height: number;
  /** Shows one line in the family's toast, green unless it is an error: "Saved a marked copy beside it". */
  toast: (message: string, kind?: "success" | "error") => void;
};
/**
 * Handed the marked copy when Done is pressed. The kit saves nothing: the
 * app keeps the copy where it belongs. Return false, or throw, to stay in
 * markup with the marks kept, as when the save failed.
 */
export type MarkupDone = (copy: Blob, info: MarkupCopy) => void | boolean | Promise<void | boolean>;

const TOOL_ICONS: Record<MarkupTool, typeof Pencil> = { draw: Pencil, arrow: MoveUpRight, text: Type, erase: Eraser };
/** The two tools whose icons have a shape to fill when picked. */
const FILLED: ReadonlySet<MarkupTool> = new Set(["draw", "erase"]);

const sayToast = (message: string, kind: "success" | "error" = "success") => (kind === "error" ? toast.error(message) : toast.success(message));

type Draft = { anchor: Point; size: number; value: string };

/** Measures a label in the stage's font. Without a canvas (a test page), it guesses from the length. */
function measureLabel(text: string, size: number, font: string, dir: "ltr" | "rtl"): LabelMetrics {
  const surface = typeof window === "undefined" || /jsdom/i.test(navigator.userAgent) ? null : createSurface(1, 1, "srgb");
  if (!surface) return { width: text.length * size * 0.55, ascent: size * 0.75, descent: size * 0.22 };
  const { context } = surface;
  context.font = labelFont(size, font);
  context.direction = dir;
  const m = context.measureText(text);
  return { width: m.width, ascent: m.actualBoundingBoxAscent || size * 0.75, descent: m.actualBoundingBoxDescent || size * 0.22 };
}

type Options = {
  src: string;
  name: string;
  natural: Size;
  imageRef: RefObject<HTMLImageElement | null>;
  stageRef: RefObject<HTMLDivElement | null>;
  onDone?: MarkupDone;
  onMarkingChange?: (marking: boolean) => void;
};

/** Markup's state: on or off, the tool, the ink, the marks and their history, and a label being typed. */
export function useMarkup({ src, name, natural, imageRef, stageRef, onDone, onMarkingChange }: Options) {
  const [marking, setMarking] = useState(false);
  const [tool, setTool] = useState<MarkupTool>("arrow");
  const [ink, setInk] = useState(MARKUP_INKS[0]!.color);
  const [marks, setMarks] = useState<ReadonlyArray<Mark>>([]);
  const [history, setHistory] = useState<ReadonlyArray<ReadonlyArray<Mark>>>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const changed = useRef(onMarkingChange);
  changed.current = onMarkingChange;
  useEffect(() => {
    changed.current?.(marking);
  }, [marking]);

  const font = () => (stageRef.current ? getComputedStyle(stageRef.current).fontFamily : "");
  const focusStage = () => stageRef.current?.focus({ preventScroll: true });

  const commit = (next: ReadonlyArray<Mark>) => {
    setHistory((h) => [...h, marks]);
    setMarks(next);
  };
  /** Keeps a typed label as a mark, and returns the marks with it. */
  const commitDraft = (): ReadonlyArray<Mark> => {
    if (!draft) return marks;
    setDraft(null);
    const text = draft.value.trim();
    if (!text) return marks;
    const dir = textDirection(text) ?? (stageRef.current && getComputedStyle(stageRef.current).direction === "rtl" ? "rtl" : "ltr");
    const family = font();
    const placed = placeLabel(draft.anchor, dir, measureLabel(text, draft.size, family, dir), draft.size, natural);
    const label: TextMark = { kind: "text", id: nextId.current++, color: ink, text, dir, ...placed };
    const next = [...marks, label];
    commit(next);
    return next;
  };

  const reset = () => {
    setMarks([]);
    setHistory([]);
    setDraft(null);
    setBusy(false);
  };
  const start = () => {
    reset();
    setTool("arrow");
    setMarking(true);
    queueMicrotask(focusStage);
  };
  /** Leaves markup. The marks go with it: Escape keeps no copy. */
  const leave = () => {
    reset();
    setMarking(false);
    queueMicrotask(focusStage);
  };
  // A new picture ends markup on the old one.
  useEffect(() => {
    reset();
    setMarking(false);
  }, [src]);

  const pick = (next: MarkupTool) => {
    commitDraft();
    setTool(next);
  };
  const pickInk = (color: string) => {
    setInk(color);
    if (tool === "erase") setTool("draw");
  };
  const undo = () => {
    if (draft) {
      setDraft(null);
      return;
    }
    const previous = history.at(-1);
    if (!previous || busy) return;
    setHistory(history.slice(0, -1));
    setMarks(previous);
  };

  const done = async () => {
    if (busy) return;
    const all = commitDraft();
    if (!all.length || !onDone) {
      leave();
      return;
    }
    setBusy(true);
    const kept = await keepCopy(onDone, { src, image: imageRef.current, name, marks: all, size: natural, font: font() });
    if (!alive.current) return;
    if (kept) leave();
    else setBusy(false);
  };

  useCaptureKeys(marking, () => {
    if (draft) {
      setDraft(null);
      focusStage();
    } else if (!busy) leave();
  });

  /** The keys on the preview while marking: D, A, T and E, Ctrl or ⌘ Z, and Enter. */
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const result = marking ? previewKey(event) : null;
    if (!result) return;
    event.preventDefault();
    event.stopPropagation();
    if ("tool" in result) pick(result.tool);
    else if (result.action === "undo") undo();
    else void done();
  };

  return {
    marking,
    tool,
    ink,
    marks,
    draft,
    busy,
    canUndo: history.length > 0 || draft !== null,
    start,
    leave,
    pick,
    pickInk,
    undo,
    done,
    onKeyDown,
    setDraft,
    commitDraft,
    add: (mark: Omit<StrokeMark, "id">) => commit([...marks, { ...mark, id: nextId.current++ }]),
    setMarks,
    /** Opens a gesture that may take several marks away as one step of Undo. */
    beginErase: () => setHistory((h) => [...h, marks]),
  };
}

export type Markup = ReturnType<typeof useMarkup>;

/**
 * Flattens the marks and hands the copy to the app. True when the app kept
 * it, false to stay in markup: the app said false, threw, or the browser
 * couldn't draw the copy. Each failure has its one-line toast.
 */
async function keepCopy(onDone: MarkupDone, input: FlattenInput): Promise<boolean> {
  const copy = await flattenMarkup(input).catch(() => null);
  if (!copy) {
    sayToast("Couldn't make the marked copy", "error");
    return false;
  }
  try {
    const kept = await onDone(copy.blob, { name: copy.name, type: copy.type, width: copy.width, height: copy.height, toast: sayToast });
    return kept !== false;
  } catch {
    sayToast("Couldn't keep the marked copy", "error");
    return false;
  }
}

/**
 * While marking, Escape belongs to markup before anything else on the page
 * (a viewer's close, a dialog's dismiss), so it is caught on the window
 * first. The side arrows are stopped there too, so an app's own file steps
 * can't take the picture away mid-drawing.
 */
function useCaptureKeys(marking: boolean, onEscape: () => void) {
  const escape = useRef(onEscape);
  escape.current = onEscape;
  useEffect(() => {
    if (!marking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        escape.current();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        // Stopped, not prevented: the caret still moves in a label's field.
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [marking]);
}

/** A markup key pressed in the preview, minus the ones a label's field or a button keeps for itself. */
function previewKey(event: ReactKeyboardEvent<HTMLElement>): MarkupKey {
  const tag = (event.target as HTMLElement).tagName;
  if (event.nativeEvent.isComposing || tag === "INPUT") return null;
  const result = markupKey(event);
  // Enter on a button presses that button.
  return result && "action" in result && result.action === "done" && tag === "BUTTON" ? null : result;
}

/** The bar while marking: the tools, the inks, Undo and Done, in the 40px the zoom used. */
export function MarkupBar({ markup }: { markup: Markup }) {
  return (
    <>
      {MARKUP_TOOLS.map(({ tool, label, key }) => {
        const Icon = TOOL_ICONS[tool];
        return (
          <button
            key={tool}
            type="button"
            className={FILLED.has(tool) ? "mv-doc-btn mv-doc-btn--fill" : "mv-doc-btn"}
            aria-pressed={markup.tool === tool}
            aria-label={`${label} (${key.toUpperCase()})`}
            title={`${label} (${key.toUpperCase()})`}
            onClick={() => markup.pick(tool)}
          >
            <Icon aria-hidden />
          </button>
        );
      })}
      <span className="mv-doc-sep" aria-hidden />
      {MARKUP_INKS.map(({ color, label }) => (
        <button
          key={color}
          type="button"
          className="mv-doc-btn mv-mark-ink"
          aria-pressed={markup.ink === color}
          aria-label={`${label} ink`}
          title={`${label} ink`}
          onClick={() => markup.pickInk(color)}
        >
          <i style={{ background: color }} />
        </button>
      ))}
      <span className="mv-doc-sep" aria-hidden />
      <button type="button" className="mv-doc-btn" aria-label="Undo" title="Undo" onClick={markup.undo} disabled={!markup.canUndo || markup.busy}>
        <Undo2 aria-hidden />
      </button>
      <button type="button" className="mv-mark-done" onClick={() => void markup.done()} disabled={markup.busy}>
        {markup.busy ? "Saving" : "Done"}
      </button>
    </>
  );
}

type Live = { id: number; kind: "draw" | "arrow"; from: Point; points: Point[]; width: number; path: SVGPathElement } | { id: number; kind: "erase" };

/** The ink layer: an SVG over the fitted picture, and the field a label is typed in. */
export function MarkupLayer({ markup, natural, imageRef }: { markup: Markup; natural: Size; imageRef: RefObject<HTMLImageElement | null> }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const liveRef = useRef<SVGGElement | null>(null);
  const live = useRef<Live | null>(null);
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0 });

  // The layer covers the picture exactly: the fitted size, centred in the
  // image's own box, as `object-fit: contain` draws it.
  useLayoutEffect(() => {
    const img = imageRef.current;
    if (!img) return;
    const place = () => {
      const fitted = fittedSize(natural, { width: img.clientWidth, height: img.clientHeight });
      setBox({
        left: img.offsetLeft + (img.clientWidth - fitted.width) / 2,
        top: img.offsetTop + (img.clientHeight - fitted.height) / 2,
        width: fitted.width,
        height: fitted.height,
      });
    };
    place();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(place);
    observer.observe(img);
    return () => observer.disconnect();
  }, [imageRef, natural]);

  /** A client point in the picture's pixels, and how many of them one screen px is. */
  const toPicture = (event: { clientX: number; clientY: number }) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const scale = rect.width ? natural.width / rect.width : 1;
    return { point: { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale }, scale };
  };

  /** Takes the mark under `point`. The first one a drag takes opens its step of Undo. */
  const erased = useRef(false);
  const eraseAt = (point: Point, scale: number) => {
    const index = markAt(markup.marks, point, MARKUP_ERASE_PX * scale);
    if (index < 0) return;
    if (!erased.current) markup.beginErase();
    erased.current = true;
    const id = markup.marks[index]!.id;
    markup.setMarks((current) => current.filter((mark) => mark.id !== id));
  };

  /** Paints a new stroke straight into the SVG, outside React, until the pointer lifts. */
  const startStroke = (id: number, kind: "draw" | "arrow", point: Point, scale: number) => {
    const layer = liveRef.current;
    if (!layer) return;
    const width = MARKUP_STROKE_PX * scale;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("stroke", markup.ink);
    path.setAttribute("stroke-width", String(width));
    if (kind === "draw") path.setAttribute("d", strokePath([point]));
    layer.appendChild(path);
    live.current = { id, kind, from: point, points: [point], width, path };
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const other = (event.pointerType === "mouse" && event.button !== 0) || !event.isPrimary;
    if (other || markup.busy || live.current) return;
    event.preventDefault();
    const { point, scale } = toPicture(event);
    markup.commitDraft();
    const tool = markup.tool;
    if (tool === "text") {
      markup.setDraft({ anchor: point, size: MARKUP_LABEL_PX * scale, value: "" });
      return;
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (tool !== "erase") return startStroke(event.pointerId, tool, point, scale);
    live.current = { id: event.pointerId, kind: "erase" };
    erased.current = false;
    eraseAt(point, scale);
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const active = live.current;
    if (!active || active.id !== event.pointerId) return;
    const { point, scale } = toPicture(event);
    if (active.kind === "erase") {
      // A drag across marks takes each one it crosses, as one Undo.
      eraseAt(point, scale);
      return;
    }
    if (active.kind === "arrow") {
      active.points = [active.from, point];
      active.path.setAttribute("d", arrowMark(active.from, point, active.width, natural)?.path ?? "");
      return;
    }
    const last = active.points[active.points.length - 1]!;
    // A point under half a screen px from the last adds nothing but length to the path.
    if (Math.hypot(point.x - last.x, point.y - last.y) < scale / 2) return;
    active.points.push(point);
    active.path.setAttribute("d", strokePath(active.points));
  };

  const finish = (event: ReactPointerEvent<SVGSVGElement>) => {
    const active = live.current;
    if (!active || active.id !== event.pointerId) return;
    live.current = null;
    if (active.kind === "erase") return;
    active.path.remove();
    if (event.type !== "pointerup") return;
    if (active.kind === "arrow") {
      const arrow = arrowMark(active.from, toPicture(event).point, active.width, natural);
      if (arrow) markup.add({ kind: "arrow", color: markup.ink, width: active.width, path: arrow.path, points: [active.from, arrow.tip] });
      return;
    }
    markup.add({ kind: "draw", color: markup.ink, width: active.width, path: strokePath(active.points), points: active.points });
  };

  const draft = markup.draft;
  const draftDir = draft ? textDirection(draft.value) : undefined;
  return (
    <>
      <svg
        ref={svgRef}
        className="mv-mark-layer"
        data-tool={markup.tool}
        viewBox={`0 0 ${natural.width} ${natural.height}`}
        preserveAspectRatio="none"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={box}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        aria-hidden
      >
        {markup.marks.map((mark) =>
          mark.kind === "text" ? (
            <text
              key={mark.id}
              x={mark.x}
              y={mark.y}
              fill={mark.color}
              stroke={MARKUP_LABEL_OUTLINE}
              strokeWidth={mark.size / 7}
              fontSize={mark.size}
              fontWeight={MARKUP_LABEL_WEIGHT}
              direction={mark.dir}
              // x is the left end in both directions, as the canvas draws it.
              textAnchor={mark.dir === "rtl" ? "end" : "start"}
              className="mv-mark-text"
            >
              {mark.text}
            </text>
          ) : (
            <path key={mark.id} d={mark.path} stroke={mark.color} strokeWidth={mark.width} />
          ),
        )}
        <g ref={liveRef} />
      </svg>
      {draft ? (
        <input
          ref={(input) => input?.focus({ preventScroll: true })}
          className="mv-mark-label"
          aria-label="Label text"
          placeholder="Add a label"
          maxLength={120}
          dir={draftDir ?? "auto"}
          value={draft.value}
          style={labelFieldStyle(draft.anchor, draftDir, natural, box)}
          onChange={(event) => markup.setDraft({ ...draft, value: event.target.value })}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            markup.commitDraft();
            svgRef.current?.closest<HTMLElement>(".mv-img-stage")?.focus({ preventScroll: true });
          }}
        />
      ) : null}
    </>
  );
}

/** The label field's width, or the picture's when that is narrower. */
const LABEL_FIELD_PX = 190;

/**
 * The label's field sits where the label will: starting at the press, to
 * its right for left-to-right words and to its left for right-to-left ones,
 * centred on the press's height and kept over the picture.
 */
function labelFieldStyle(anchor: Point, dir: "ltr" | "rtl" | undefined, natural: Size, box: { left: number; top: number; width: number; height: number }) {
  const width = Math.min(LABEL_FIELD_PX, box.width);
  const x = box.left + (anchor.x / Math.max(1, natural.width)) * box.width;
  const y = box.top + (anchor.y / Math.max(1, natural.height)) * box.height;
  const left = Math.max(box.left, Math.min(dir === "rtl" ? x - width : x, box.left + box.width - width));
  return { left: `${left}px`, top: `${y}px`, width: `${width}px` };
}
