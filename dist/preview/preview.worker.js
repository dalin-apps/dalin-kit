import { createPreviewEngine } from "./preview-engine.js";
const engine = createPreviewEngine((message) => self.postMessage(message), new AbortController().signal);
self.onmessage = (event) => { void engine(event.data); };
//# sourceMappingURL=preview.worker.js.map