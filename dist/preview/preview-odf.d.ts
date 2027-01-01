/**
 * OpenDocument text, spreadsheets and presentations (0.37): LibreOffice's
 * .odt, .ods and .odp. Each is a zip with its body in `content.xml`. The
 * preview reads the words, the tables and the slides' text, and leaves out
 * styles and drawings.
 */
import type { Sheet } from "./preview-data.js";
export type DocBlock = {
    kind: "heading";
    level: number;
    text: string;
} | {
    kind: "paragraph";
    text: string;
} | {
    kind: "item";
    text: string;
} | {
    kind: "table";
    rows: string[][];
};
export type OdfSlide = {
    title: string;
    lines: string[];
};
/** The blocks of an .odt: headings, paragraphs, list items and tables, in order. */
export declare function readOdt(xml: string): DocBlock[];
/** The sheets of an .ods, in the shape the Excel view draws. */
export declare function readOds(xml: string): Sheet[];
/** The slides of an .odp: each page's name and the lines of text in its frames. */
export declare function readOdp(xml: string): OdfSlide[];
//# sourceMappingURL=preview-odf.d.ts.map