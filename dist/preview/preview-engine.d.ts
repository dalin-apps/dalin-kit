import { type TextPage } from "./preview-data.js";
type OpenRequest = {
    op: "text" | "zip" | "xlsx" | "pptx" | "docx" | "image";
    url: string;
    name: string;
};
/** `unlock` retries a locked file with a password. The worker kept its bytes, so only the password travels. */
export type PreviewRequest = OpenRequest | {
    op: "page";
    start: number;
} | {
    op: "member";
    name: string;
} | {
    op: "unlock";
    password: string;
};
/** `password` asks for one: the file is locked, or the last try was wrong. */
export type PreviewMessage = {
    type: "text";
    page: TextPage;
} | {
    type: "result";
    value: unknown;
} | {
    type: "error";
    message: string;
} | {
    type: "password";
    incorrect: boolean;
};
export declare function createPreviewEngine(send: (message: PreviewMessage) => void, signal: AbortSignal): (request: PreviewRequest) => Promise<void>;
export {};
//# sourceMappingURL=preview-engine.d.ts.map