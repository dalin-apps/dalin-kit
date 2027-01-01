import type { DocBlock } from "./preview-odf.js";
type OnFail = (message: string | true) => void;
type Source = {
    url: string;
    name: string;
    onFail: OnFail;
};
export declare function AudioDoc({ url, name, onFail }: Source): import("react").JSX.Element;
export declare function VideoDoc({ url, name, onFail }: Source): import("react").JSX.Element;
/** An HTML file drawn in a sandboxed frame that runs nothing and loads nothing, with its source a toggle away. */
export declare function HtmlDoc({ url, name, onFail }: Source): import("react").JSX.Element;
/** A font's own name, a grid of its glyphs and a waterfall of sizes, drawn with the file itself. */
export declare function FontDoc({ url, name, onFail }: Source): import("react").JSX.Element;
/** A Mermaid diagram, rendered in the worker and shown as a picture, so nothing in it can run or load. */
export declare function MermaidDoc({ url, name, onFail }: Source): import("react").JSX.Element;
/** A database's tables, a tab each, with their column names and first 200 rows. */
export declare function SqliteDoc({ url, name, onFail }: Source): import("react").JSX.Element;
export declare function OdsDoc({ url, name, onFail }: Source): import("react").JSX.Element;
type Group = DocBlock | {
    kind: "list";
    items: string[];
};
/** Runs of list items joined into one list, so each draws as a `<ul>`. */
export declare function groupBlocks(blocks: DocBlock[]): Group[];
/** An OpenDocument text or an RTF file: its words, in the reading view Markdown uses. */
export declare function OdtDoc({ url, name, onFail }: Source): import("react").JSX.Element;
export declare function RtfDoc({ url, name, onFail }: Source): import("react").JSX.Element;
/** An OpenDocument presentation: each slide's name and the text on it. */
export declare function OdpDoc({ url, name, onFail }: Source): import("react").JSX.Element;
/** A notebook's cells: markdown as prose, code with its run count, outputs under it. */
export declare function NotebookDoc({ url, name, onFail }: Source): import("react").JSX.Element;
/** An EPUB book, a chapter at a time, on a white page in a sandboxed frame. */
export declare function EpubDoc({ url, name, onFail }: Source): import("react").JSX.Element;
export {};
//# sourceMappingURL=preview-more-views.d.ts.map