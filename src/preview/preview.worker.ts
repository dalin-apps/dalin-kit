import { createPreviewEngine, type PreviewRequest } from "./preview-engine.js";

const engine = createPreviewEngine((message) => self.postMessage(message), new AbortController().signal);
self.onmessage = (event: MessageEvent<PreviewRequest>) => { void engine(event.data); };
