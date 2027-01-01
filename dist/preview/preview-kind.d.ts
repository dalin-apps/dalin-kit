/**
 * Which view draws a file. 0.37 adds every kind T3 Code previews that the
 * kit lacked: audio, video, HTML, fonts, Mermaid diagrams, tar archives,
 * SQLite databases, OpenDocument files, RTF, EPUB books and notebooks.
 */
export type PreviewKind = "image" | "pdf" | "text" | "markdown" | "csv" | "docx" | "xlsx" | "pptx" | "zip" | "audio" | "video" | "html" | "font" | "mermaid" | "tar" | "sqlite" | "odt" | "ods" | "odp" | "rtf" | "epub" | "ipynb";
export declare function previewKind(name: string, mime: string | null): PreviewKind | null;
export declare function comparable(name: string, mime: string | null): boolean;
//# sourceMappingURL=preview-kind.d.ts.map