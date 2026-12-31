import type { PreviewMessage, PreviewRequest } from "./preview-engine.js";
export declare function previewClient(receive: (message: PreviewMessage) => void): {
    send: (request: PreviewRequest) => void;
    close: () => void;
};
//# sourceMappingURL=preview-client.d.ts.map