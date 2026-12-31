import type { PreviewMessage, PreviewRequest } from "./preview-engine.js";

export function previewClient(receive: (message: PreviewMessage) => void) {
  if (typeof Worker !== "undefined") {
    const worker = new Worker(new URL("./preview.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<PreviewMessage>) => receive(event.data);
    worker.onerror = () => receive({ type: "error", message: "Preview worker did not load" });
    return { send: (request: PreviewRequest) => worker.postMessage(request), close: () => worker.terminate() };
  }
  const controller = new AbortController();
  const engine = import("./preview-engine.js").then(({ createPreviewEngine }) => createPreviewEngine((message) => {
    if (!controller.signal.aborted) receive(message);
  }, controller.signal));
  return { send: (request: PreviewRequest) => { void engine.then((run) => run(request)); }, close: () => controller.abort() };
}
