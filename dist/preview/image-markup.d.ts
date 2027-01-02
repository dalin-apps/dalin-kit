/**
 * Markup on the image stage (0.43): the pure half. Marks are kept in the
 * picture's own pixels (its natural size, turned the way the browser shows
 * it), so they land on the same spot however big the stage draws it. The
 * behaviour follows T3 Code's ImageAnnotationOverlay; the code is the kit's.
 */
import type { Point, Size } from "./image-stage.js";
export type MarkupTool = "draw" | "arrow" | "text" | "erase";
export type TextDirection = "ltr" | "rtl";
export type Rect = {
    x: number;
    y: number;
    width: number;
    height: number;
};
/** The four tools in the bar's order, with the key that picks each. */
export declare const MARKUP_TOOLS: ReadonlyArray<{
    tool: MarkupTool;
    label: string;
    key: string;
}>;
/** The four inks. Every one is light enough to carry the dark outline a label wears. */
export declare const MARKUP_INKS: ReadonlyArray<{
    color: string;
    label: string;
}>;
/** A stroke's width and a label's size on screen, in CSS px at the fit. */
export declare const MARKUP_STROKE_PX = 5;
export declare const MARKUP_LABEL_PX = 20;
/** How near a press must land to a stroke to erase it, on screen. */
export declare const MARKUP_ERASE_PX = 8;
/** The dark rim under a label, so it reads on a light or a busy photo. */
export declare const MARKUP_LABEL_OUTLINE = "rgba(0, 0, 0, 0.6)";
export declare const MARKUP_LABEL_WEIGHT = 600;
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
/**
 * A freehand path through `points`, smoothed: each point is a curve's
 * control and the path runs through the midpoints between them. One point
 * is a dot, drawn as a hair of a line so its round caps show.
 */
export declare function strokePath(points: ReadonlyArray<Point>): string;
/**
 * An arrow from `from` to `to`, its tip kept inside the picture, with a
 * head that grows with the stroke and never outgrows a short arrow. Null
 * while it is shorter than the stroke is wide, so a click draws nothing.
 */
export declare function arrowMark(from: Point, to: Point, width: number, picture: Size): {
    path: string;
    tip: Point;
} | null;
/**
 * Which way a label reads: by its words, so an Arabic label that opens
 * with an English name still reads right to left. A tie goes to the first
 * word. Undefined for text with no letters, which follows the page.
 */
export declare function textDirection(text: string): TextDirection | undefined;
/** A label's measured box at `size`: its advance and how far it reaches above and below the baseline. */
export type LabelMetrics = {
    width: number;
    ascent: number;
    descent: number;
};
/**
 * Where a label sits. It starts at the press: a left-to-right label runs
 * right from it and a right-to-left one runs left, centred on the press's
 * height. It shrinks to fit a picture narrower than it is, and is moved
 * back inside the picture where it would run off an edge.
 */
export declare function placeLabel(anchor: Point, dir: TextDirection, measured: LabelMetrics, size: number, picture: Size): {
    x: number;
    y: number;
    size: number;
    bounds: Rect;
};
/**
 * The mark Erase takes at `point`: the newest one drawn there, so the
 * mark on top goes first. A stroke is hit within `reach` of its line, or
 * within its own width when that is wider; a label anywhere in its box.
 * -1 when nothing is there.
 */
export declare function markAt(marks: ReadonlyArray<Mark>, point: Point, reach: number): number;
export type MarkupKey = {
    tool: MarkupTool;
} | {
    action: "undo" | "done";
} | null;
/**
 * What a key does while marking up: D, A, T and E pick a tool, Ctrl or ⌘
 * and Z undoes, Enter keeps a copy. Escape is handled before the page sees
 * it, so it is not here. Null for a key markup leaves alone.
 */
export declare function markupKey(event: {
    key: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
}): MarkupKey;
/**
 * The type the marked copy is written in. A JPEG or a WebP stays what it
 * was. A HEIC is a camera's photo, so it becomes a JPEG rather than a PNG
 * ten times its size. Anything else becomes a PNG, which loses nothing.
 */
export declare function markupType(sourceType: string, name: string): "image/jpeg" | "image/webp" | "image/png";
/**
 * The copy's name: "Chapel stage.jpg" becomes "Chapel stage marked.jpg".
 * The extension follows the type the copy was written in, keeping the
 * original's spelling (".jpeg", ".JPG") when the type is the same.
 */
export declare function markedName(name: string, type: string): string;
//# sourceMappingURL=image-markup.d.ts.map