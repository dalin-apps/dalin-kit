import { type TextPage } from "./preview-data.js";
export type PreviewRequest = {
    op: "text" | "zip" | "xlsx" | "pptx" | "docx" | "image";
    url: string;
    name: string;
} | {
    op: "page";
    start: number;
} | {
    op: "member";
    name: string;
};
export type PreviewMessage = {
    type: "text";
    page: TextPage;
} | {
    type: "result";
    value: unknown;
} | {
    type: "error";
    message: string;
};
export declare function createPreviewEngine(send: (message: PreviewMessage) => void, signal: AbortSignal): (request: PreviewRequest) => Promise<void>;
//# sourceMappingURL=preview-engine.d.ts.map