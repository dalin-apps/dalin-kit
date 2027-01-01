import { type ReactNode } from "react";
import { type PreviewKind } from "./preview-kind.js";
import { type Sheet } from "./preview-data.js";
import { type MarkupDone } from "./image-markup-view.js";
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
export declare function ImageDoc({ url, name, onFail, set, onMarkupDone, onMarkingChange, }: {
    url: string;
    name: string;
    onFail: OnFail;
    set?: ImageSet;
} & ImageMarkup): import("react").JSX.Element;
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
export declare function PageControls({ label, canPrev, canNext, onPrev, onNext, pageHint, }: {
    label: string;
    canPrev: boolean;
    canNext: boolean;
    onPrev: () => void;
    onNext: () => void;
    pageHint?: string;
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
 * Tabs of tables, a page of rows at a time: an Excel or OpenDocument
 * workbook, or a database's tables (0.37). `headers` names a tab's
 * columns; left out, they are Excel's letters. `note` is a line for a tab
 * whose table couldn't be read whole.
 */
export declare function SheetsView({ sheets, headers, notes, empty, label, }: {
    sheets: Sheet[];
    headers?: (index: number) => string[];
    notes?: (index: number) => string | undefined;
    empty?: string;
    label?: string;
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
export declare function ZipDoc({ url, name, onFail, renderMember, op, }: {
    /** "tar" reads a .tar, .tar.gz, .tgz or lone .gz (0.37). */
    op: "zip" | "tar";
    url: string;
    name: string;
    onFail: OnFail;
    renderMember: (member: OpenMember) => ReactNode;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=preview-doc-views.d.ts.map