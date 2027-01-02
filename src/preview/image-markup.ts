/**
 * Markup on the image stage (0.43): the pure half. Marks are kept in the
 * picture's own pixels (its natural size, turned the way the browser shows
 * it), so they land on the same spot however big the stage draws it. The
 * behaviour follows T3 Code's ImageAnnotationOverlay; the code is the kit's.
 */
import type { Point, Size } from "./image-stage.js";

export type MarkupTool = "draw" | "arrow" | "text" | "erase";
export type TextDirection = "ltr" | "rtl";
export type Rect = { x: number; y: number; width: number; height: number };

/** The four tools in the bar's order, with the key that picks each. */
export const MARKUP_TOOLS: ReadonlyArray<{ tool: MarkupTool; label: string; key: string }> = [
  { tool: "draw", label: "Draw", key: "d" },
  { tool: "arrow", label: "Arrow", key: "a" },
  { tool: "text", label: "Text", key: "t" },
  { tool: "erase", label: "Erase", key: "e" },
];

/** The four inks. Every one is light enough to carry the dark outline a label wears. */
export const MARKUP_INKS: ReadonlyArray<{ color: string; label: string }> = [
  { color: "#ff5a52", label: "Red" },
  { color: "#ffd23f", label: "Yellow" },
  { color: "#56adff", label: "Blue" },
  { color: "#ffffff", label: "White" },
];

/** A stroke's width and a label's size on screen, in CSS px at the fit. */
export const MARKUP_STROKE_PX = 5;
export const MARKUP_LABEL_PX = 20;
/** How near a press must land to a stroke to erase it, on screen. */
export const MARKUP_ERASE_PX = 8;
/** The dark rim under a label, so it reads on a light or a busy photo. */
export const MARKUP_LABEL_OUTLINE = "rgba(0, 0, 0, 0.6)";
export const MARKUP_LABEL_WEIGHT = 600;

export type StrokeMark = {
  kind: "draw" | "arrow";
  id: number;
  color: string;
  width: number;
  /** The SVG path, which a canvas draws as a `Path2D` too. */
  path: string;
  /** For a drawing every point, for an arrow its tail and its tip. */
  points: Point[];
};
export type TextMark = {
  kind: "text";
  id: number;
  color: string;
  size: number;
  text: string;
  dir: TextDirection;
  /** The left end of the baseline: a label is drawn from there in either direction. */
  x: number;
  y: number;
  bounds: Rect;
};
export type Mark = StrokeMark | TextMark;

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * A freehand path through `points`, smoothed: each point is a curve's
 * control and the path runs through the midpoints between them. One point
 * is a dot, drawn as a hair of a line so its round caps show.
 */
export function strokePath(points: ReadonlyArray<Point>): string {
  const first = points[0];
  if (!first) return "";
  if (points.length === 1) return `M ${round(first.x)} ${round(first.y)} l 0.01 0`;
  let d = `M ${round(first.x)} ${round(first.y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const q = points[i + 1]!;
    d += ` Q ${round(p.x)} ${round(p.y)} ${round((p.x + q.x) / 2)} ${round((p.y + q.y) / 2)}`;
  }
  const last = points[points.length - 1]!;
  return `${d} L ${round(last.x)} ${round(last.y)}`;
}

/**
 * An arrow from `from` to `to`, its tip kept inside the picture, with a
 * head that grows with the stroke and never outgrows a short arrow. Null
 * while it is shorter than the stroke is wide, so a click draws nothing.
 */
export function arrowMark(from: Point, to: Point, width: number, picture: Size): { path: string; tip: Point } | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // How much of the drag stays inside the picture before the tip leaves it.
  const fraction = Math.min(
    1,
    dx === 0 ? 1 : ((dx > 0 ? picture.width : 0) - from.x) / dx,
    dy === 0 ? 1 : ((dy > 0 ? picture.height : 0) - from.y) / dy,
  );
  const length = Math.hypot(dx, dy) * Math.max(0, fraction);
  if (length < width) return null;
  const tip = { x: from.x + dx * fraction, y: from.y + dy * fraction };
  const angle = Math.atan2(dy, dx);
  const head = Math.min(width * 4.5, length * 0.6);
  const wing = (turn: number) => `${round(tip.x - head * Math.cos(angle + turn))} ${round(tip.y - head * Math.sin(angle + turn))}`;
  const t = `${round(tip.x)} ${round(tip.y)}`;
  return { path: `M ${round(from.x)} ${round(from.y)} L ${t} M ${wing(-Math.PI / 7)} L ${t} L ${wing(Math.PI / 7)}`, tip };
}

// Hebrew, Arabic, Syriac, Thaana, NKo and their neighbours up to Arabic
// Extended-A, their presentation forms, and the supplementary RTL blocks.
const RTL_LETTER = /[֐-ࣿיִ-﷿ﹰ-ﻼ\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;
const LETTER = /\p{L}/u;

/**
 * Which way a label reads: by its words, so an Arabic label that opens
 * with an English name still reads right to left. A tie goes to the first
 * word. Undefined for text with no letters, which follows the page.
 */
export function textDirection(text: string): TextDirection | undefined {
  let rtl = 0;
  let ltr = 0;
  let first: TextDirection | undefined;
  for (const word of text.split(/\s+/)) {
    const letter = LETTER.exec(word)?.[0];
    if (!letter) continue;
    const dir: TextDirection = RTL_LETTER.test(letter) ? "rtl" : "ltr";
    first ??= dir;
    if (dir === "rtl") rtl++;
    else ltr++;
  }
  if (rtl === ltr) return first;
  return rtl > ltr ? "rtl" : "ltr";
}

/** A label's measured box at `size`: its advance and how far it reaches above and below the baseline. */
export type LabelMetrics = { width: number; ascent: number; descent: number };

/**
 * Where a label sits. It starts at the press: a left-to-right label runs
 * right from it and a right-to-left one runs left, centred on the press's
 * height. It shrinks to fit a picture narrower than it is, and is moved
 * back inside the picture where it would run off an edge.
 */
export function placeLabel(
  anchor: Point,
  dir: TextDirection,
  measured: LabelMetrics,
  size: number,
  picture: Size,
): { x: number; y: number; size: number; bounds: Rect } {
  const rim = size / 7;
  const fit = Math.min(1, (picture.width - rim * 2) / Math.max(1, measured.width), (picture.height - rim * 2) / Math.max(1, measured.ascent + measured.descent));
  const scale = Math.max(0.1, fit);
  const width = measured.width * scale;
  const ascent = measured.ascent * scale;
  const descent = measured.descent * scale;
  const pad = (rim * scale) / 2;
  const left = dir === "rtl" ? anchor.x - width : anchor.x;
  const x = Math.max(pad, Math.min(left, picture.width - width - pad));
  const baseline = anchor.y + (ascent - descent) / 2;
  const y = Math.max(ascent + pad, Math.min(baseline, picture.height - descent - pad));
  return {
    x: round(x),
    y: round(y),
    size: size * scale,
    bounds: { x: x - pad, y: y - ascent - pad, width: width + pad * 2, height: ascent + descent + pad * 2 },
  };
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * The mark Erase takes at `point`: the newest one drawn there, so the
 * mark on top goes first. A stroke is hit within `reach` of its line, or
 * within its own width when that is wider; a label anywhere in its box.
 * -1 when nothing is there.
 */
export function markAt(marks: ReadonlyArray<Mark>, point: Point, reach: number): number {
  for (let i = marks.length - 1; i >= 0; i--) {
    const mark = marks[i]!;
    if (mark.kind === "text") {
      const b = mark.bounds;
      if (point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height) return i;
      continue;
    }
    const near = Math.max(reach, mark.width);
    const pts = mark.points;
    if (pts.length === 1 && Math.hypot(point.x - pts[0]!.x, point.y - pts[0]!.y) <= near) return i;
    for (let j = 1; j < pts.length; j++) {
      if (distanceToSegment(point, pts[j - 1]!, pts[j]!) <= near) return i;
    }
  }
  return -1;
}

export type MarkupKey = { tool: MarkupTool } | { action: "undo" | "done" } | null;

/**
 * What a key does while marking up: D, A, T and E pick a tool, Ctrl or ⌘
 * and Z undoes, Enter keeps a copy. Escape is handled before the page sees
 * it, so it is not here. Null for a key markup leaves alone.
 */
export function markupKey(event: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }): MarkupKey {
  const key = event.key.toLowerCase();
  const mod = event.ctrlKey || event.metaKey;
  if (mod && !event.altKey && !event.shiftKey && key === "z") return { action: "undo" };
  if (mod || event.altKey || event.shiftKey) return null;
  if (event.key === "Enter") return { action: "done" };
  const found = MARKUP_TOOLS.find((t) => t.key === key);
  return found ? { tool: found.tool } : null;
}

const TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  tif: "image/tiff",
  tiff: "image/tiff",
  bmp: "image/bmp",
  svg: "image/svg+xml",
};
const EXTENSION_BY_TYPE: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function splitName(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? { base: name.slice(0, dot), ext: name.slice(dot + 1) } : { base: name, ext: "" };
}

/**
 * The type the marked copy is written in. A JPEG or a WebP stays what it
 * was. A HEIC is a camera's photo, so it becomes a JPEG rather than a PNG
 * ten times its size. Anything else becomes a PNG, which loses nothing.
 */
export function markupType(sourceType: string, name: string): "image/jpeg" | "image/webp" | "image/png" {
  const type = (sourceType && sourceType !== "application/octet-stream" ? sourceType : TYPE_BY_EXTENSION[splitName(name).ext.toLowerCase()]) ?? "";
  if (type === "image/jpeg" || type === "image/webp") return type;
  if (type === "image/heic" || type === "image/heif") return "image/jpeg";
  return "image/png";
}

/**
 * The copy's name: "Chapel stage.jpg" becomes "Chapel stage marked.jpg".
 * The extension follows the type the copy was written in, keeping the
 * original's spelling (".jpeg", ".JPG") when the type is the same.
 */
export function markedName(name: string, type: string): string {
  const { base, ext } = splitName(name);
  const wanted = EXTENSION_BY_TYPE[type] ?? "png";
  const same = TYPE_BY_EXTENSION[ext.toLowerCase()] === type;
  return `${base || "Image"} marked.${same ? ext : wanted}`;
}
