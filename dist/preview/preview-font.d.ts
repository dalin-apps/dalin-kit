/**
 * What the font preview needs besides the browser's FontFace (0.37): the
 * family's own name from a TrueType or OpenType file, the waterfall's sizes
 * and the glyphs the grid shows.
 */
export declare const FONT_SIZES: number[];
export declare const FONT_SAMPLE = "Sphinx of black quartz, judge my vow.";
export declare const FONT_GLYPHS: string[];
/**
 * The name a .ttf or .otf gives itself: its full name (name ID 4), else
 * its family (ID 1). Null for WOFF and WOFF2 and for a file with no name
 * table.
 */
export declare function fontName(bytes: Uint8Array): string | null;
//# sourceMappingURL=preview-font.d.ts.map