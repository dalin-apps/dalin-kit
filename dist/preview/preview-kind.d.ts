export type PreviewKind = "image" | "pdf" | "text" | "markdown" | "csv" | "docx" | "xlsx" | "pptx" | "zip";
export declare function previewKind(name: string, mime: string | null): PreviewKind | null;
export declare function comparable(name: string, mime: string | null): boolean;
//# sourceMappingURL=preview-kind.d.ts.map