import { csvRows, limitedBlob, PAGE_ROWS } from "./preview-data.js";
import { memberBlob, memberSize, openArchive, readPresentation, readWorkbook } from "./preview-office.js";
import { streamText } from "./preview-text.js";
export function createPreviewEngine(send, signal) {
    let lines = [], rows = [], columns = 0, cut = false, loading = true, start = 0;
    let zip = null;
    let markdown;
    const page = () => send({ type: "text", page: { start, lines: lines.slice(start, start + PAGE_ROWS).map((l) => l.slice(0, 32768)), rows: rows.slice(start, start + PAGE_ROWS), count: rows.length || lines.length, columns, cut, loading, markdown } });
    return async (request) => {
        try {
            if (request.op === "page") {
                start = request.start;
                page();
                return;
            }
            if (request.op === "member") {
                if (!zip)
                    throw new Error("Archive is not open");
                send({ type: "result", value: { name: request.name, blob: await memberBlob(zip, request.name) } });
                return;
            }
            if (request.op === "text") {
                const csv = /\.(csv|tsv)$/i.test(request.name), md = /\.(md|markdown)$/i.test(request.name);
                await streamText(request.url, signal, (body, truncated, pending) => {
                    if (signal.aborted)
                        return;
                    loading = pending;
                    cut = truncated;
                    if (csv) {
                        rows = csvRows(body, /\.tsv$/i.test(request.name) ? "\t" : ",");
                        columns = rows.reduce((n, r) => Math.max(n, r.length), 0);
                    }
                    else
                        lines = body.split(/\r?\n/);
                    if (md) {
                        markdown = body.slice(0, 1024 * 1024);
                        cut ||= body.length > markdown.length;
                    }
                    cut ||= lines.some((l) => l.length > 32768);
                    page();
                });
                return;
            }
            if (request.op === "image") {
                const { decodeImage } = await import("./preview-image.js");
                send({ type: "result", value: await decodeImage(request.url, request.name, signal) });
                return;
            }
            const blob = await limitedBlob(request.url, signal);
            zip = await openArchive(blob);
            let value;
            switch (request.op) {
                case "zip":
                    value = Object.values(zip.files).map((e) => ({ name: e.name, size: memberSize(e), modified: e.date.getTime(), dir: e.dir }));
                    break;
                case "xlsx":
                    value = await readWorkbook(zip);
                    break;
                case "pptx":
                    value = await readPresentation(zip);
                    break;
                case "docx":
                    value = blob;
                    break;
            }
            if (!signal.aborted)
                send({ type: "result", value });
        }
        catch (error) {
            if (!signal.aborted)
                send({ type: "error", message: error instanceof Error ? error.message : "Preview did not load" });
        }
    };
}
//# sourceMappingURL=preview-engine.js.map