import { type ReactNode } from "react";
import { type PreviewKind } from "./preview-kind.js";
type OnFail = (message: string | true) => void;
/** A set of pictures the stage steps through with the side arrows and the pager. */
export type ImageSet = {
    items: ReadonlyArray<{
        url: string;
        name: string;
    }>;
    index: number;
    onIndexChange: (index: number) => void;
};
/**
 * The image preview: a stage that zooms where you point, with the lazy
 * worker decode for HEIC and TIFF when the browser can't draw one. With a
 * `set`, the side arrows and the pager step through its pictures.
 */
export declare function ImageDoc({ url, name, onFail, set }: {
    url: string;
    name: string;
    onFail: OnFail;
    set?: ImageSet;
}): import("react").JSX.Element;
/**
 * Worker-backed large text, CSV/TSV, and Markdown preview.
 * Streams the first 16 KiB for instant paint, pages long files in 160-row
 * windows, and mounts a clip-aware SelectionToolbar for copying quotes.
 */
export declare function TextCsvMarkdownDoc({ kind, url, name, onFail, }: {
    kind: "text" | "csv" | "markdown";
    url: string;
    name: string;
    onFail: OnFail;
}): import("react").JSX.Element;
/**
 * Word (.docx) preview: fetches bounded bytes in the worker and renders Word
 * pages into calm Dalin #1c1c1c chrome with docx-preview.
 */
export declare function DocxDoc({ url, name, onFail }: {
    url: string;
    name: string;
    onFail: OnFail;
}): import("react").JSX.Element;
/** Excel column letters: 0 -> A, 25 -> Z, 26 -> AA. */
export declare function excelColumnLabel(index: number): string;
/**
 * Spreadsheet (.xlsx) preview with sheet tabs and paged cells.
 */
export declare function XlsxDoc({ url, name, onFail }: {
    url: string;
    name: string;
    onFail: OnFail;
}): import("react").JSX.Element;
/**
 * Presentation (.pptx) preview with slide navigation and clean blob URL cleanup
 * for embedded slide images.
 */
export declare function PptxDoc({ url, name, onFail }: {
    url: string;
    name: string;
    onFail: OnFail;
}): import("react").JSX.Element;
type OpenMember = {
    name: string;
    kind: PreviewKind;
    url: string;
};
/**
 * ZIP archive browser: lists folders and files matching Drive's file-row
 * language, steps into folders and text/image members without extracting, and
 * preserves scroll position on Back.
 */
export declare function ZipDoc({ url, name, onFail, renderMember, }: {
    url: string;
    name: string;
    onFail: OnFail;
    renderMember: (member: OpenMember) => ReactNode;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=preview-doc-views.d.ts.map