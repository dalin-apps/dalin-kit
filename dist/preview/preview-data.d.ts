export declare const TEXT_BYTES: number;
export declare const FIRST_BYTES: number;
export declare const MAX_PIXELS = 32000000;
export declare const MAX_MEMBER_BYTES: number;
export declare const PAGE_ROWS = 32;
export type ArchiveEntry = {
    name: string;
    size: number;
    modified: number;
    dir: boolean;
};
export type Sheet = {
    name: string;
    rows: string[][];
    columns: number;
};
export type SlideShape = {
    x: number;
    y: number;
    width: number;
    height: number;
    text?: string;
    image?: Blob;
    size?: number;
};
export type Slide = {
    width: number;
    height: number;
    shapes: SlideShape[];
};
export type TextPage = {
    start: number;
    lines: string[];
    rows: string[][];
    count: number;
    columns: number;
    cut: boolean;
    loading: boolean;
    markdown?: string;
};
export declare function csvRows(text: string, separator?: string): string[][];
export declare function archiveChildren(entries: ArchiveEntry[], folder: string): ArchiveEntry[];
export declare function safeMember(name: string): boolean;
export declare function checkPixels(width: number, height: number): void;
export declare function limitedBlob(url: string, signal: AbortSignal, limit?: number): Promise<Blob>;
//# sourceMappingURL=preview-data.d.ts.map