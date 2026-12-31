export function previewClient(receive) {
    if (typeof Worker !== "undefined") {
        const worker = new Worker(new URL("./preview.worker.js", import.meta.url), { type: "module" });
        worker.onmessage = (event) => receive(event.data);
        worker.onerror = () => receive({ type: "error", message: "Preview worker did not load" });
        return { send: (request) => worker.postMessage(request), close: () => worker.terminate() };
    }
    const controller = new AbortController();
    const engine = import("./preview-engine.js").then(({ createPreviewEngine }) => createPreviewEngine((message) => {
        if (!controller.signal.aborted)
            receive(message);
    }, controller.signal));
    return { send: (request) => { void engine.then((run) => run(request)); }, close: () => controller.abort() };
}
//# sourceMappingURL=preview-client.js.map