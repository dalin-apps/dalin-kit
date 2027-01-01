/**
 * Markup on the image stage (0.43): the bar's tools, the ink layer over the
 * picture and the field a label is typed in. The picture's natural pixels
 * are the layer's coordinates, so a mark is where it was drawn at any size.
 *
 * A stroke paints straight into the SVG as the pointer moves, so drawing
 * never re-renders the page, and becomes a mark when the pointer lifts.
 */
import { type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { type Mark, type MarkupTool, type StrokeMark } from "./image-markup.js";
import { type Point, type Size } from "./image-stage.js";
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
type Draft = {
    anchor: Point;
    size: number;
    value: string;
};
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
export declare function useMarkup({ src, name, natural, imageRef, stageRef, onDone, onMarkingChange }: Options): {
    marking: boolean;
    tool: MarkupTool;
    ink: string;
    marks: readonly Mark[];
    draft: Draft | null;
    busy: boolean;
    canUndo: boolean;
    start: () => void;
    leave: () => void;
    pick: (next: MarkupTool) => void;
    pickInk: (color: string) => void;
    undo: () => void;
    done: () => Promise<void>;
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
    setDraft: import("react").Dispatch<import("react").SetStateAction<Draft | null>>;
    commitDraft: () => ReadonlyArray<Mark>;
    add: (mark: Omit<StrokeMark, "id">) => void;
    setMarks: import("react").Dispatch<import("react").SetStateAction<readonly Mark[]>>;
    /** Opens a gesture that may take several marks away as one step of Undo. */
    beginErase: () => void;
};
export type Markup = ReturnType<typeof useMarkup>;
/** The bar while marking: the tools, the inks, Undo and Done, in the 40px the zoom used. */
export declare function MarkupBar({ markup }: {
    markup: Markup;
}): import("react").JSX.Element;
/** The ink layer: an SVG over the fitted picture, and the field a label is typed in. */
export declare function MarkupLayer({ markup, natural, imageRef }: {
    markup: Markup;
    natural: Size;
    imageRef: RefObject<HTMLImageElement | null>;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=image-markup-view.d.ts.map