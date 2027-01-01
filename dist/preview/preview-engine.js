import { csvRows, limitedBlob, PAGE_ROWS } from "./preview-data.js";
import { memberBlob, memberSize, openArchive, readPresentation, readWorkbook } from "./preview-office.js";
import { streamText } from "./preview-text.js";
import { isEncryptedOffice, PasswordError } from "./preview-lock.js";
export function createPreviewEngine(send, signal) {
    let lines = [], rows = [], columns = 0, cut = false, loading = true, start = 0;
    let zip = null;
    let markdown;
    /** A locked Office file waiting for its password, with the bytes already fetched. */
    let locked = null;
    const read = async (op, blob) => {
        zip = await openArchive(blob);
        switch (op) {
            case "zip": return Object.values(zip.files).map((e) => ({ name: e.name, size: memberSize(e), modified: e.date.getTime(), dir: e.dir }));
            case "xlsx": return readWorkbook(zip);
            case "pptx": return readPresentation(zip);
            default: return blob;
        }
    };
    const page = () => send({ type: "text", page: { start, lines: lines.slice(start, start + PAGE_ROWS).map((l) => l.slice(0, 32768)), rows: rows.slice(start, start + PAGE_ROWS), count: rows.length || lines.length, columns, cut, loading, markdown } });
    const result = (value) => {
        if (!signal.aborted)
            send({ type: "result", value });
    };
    const text = (request) => {
        const csv = /\.(csv|tsv)$/i.test(request.name), md = /\.(md|markdown)$/i.test(request.name);
        return streamText(request.url, signal, (body, truncated, pending) => {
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
    };
    const image = async (request) => {
        const { decodeImage } = await import("./preview-image.js");
        send({ type: "result", value: await decodeImage(request.url, request.name, signal) });
    };
    const archive = async (request) => {
        const blob = await limitedBlob(request.url, signal);
        if (request.op !== "zip") {
            const bytes = new Uint8Array(await blob.arrayBuffer());
            if (isEncryptedOffice(bytes)) {
                locked = { op: request.op, bytes };
                send({ type: "password", incorrect: false });
                return;
            }
        }
        result(await read(request.op, blob));
    };
    const unlock = async (password) => {
        if (!locked)
            return;
        const { decryptOffice } = await import("./preview-office-crypt.js");
        let opened;
        try {
            opened = decryptOffice(locked.bytes, password);
        }
        catch (error) {
            if (!(error instanceof PasswordError))
                throw error;
            send({ type: "password", incorrect: true });
            return;
        }
        const op = locked.op;
        locked = null;
        result(await read(op, new Blob([opened])));
    };
    const member = async (name) => {
        if (!zip)
            throw new Error("Archive is not open");
        send({ type: "result", value: { name, blob: await memberBlob(zip, name) } });
    };
    const run = (request) => {
        switch (request.op) {
            case "page":
                start = request.start;
                return page();
            case "member": return member(request.name);
            case "unlock": return unlock(request.password);
            case "text": return text(request);
            case "image": return image(request);
            default: return archive(request);
        }
    };
    return async (request) => {
        try {
            await run(request);
        }
        catch (error) {
            if (!signal.aborted)
                send({ type: "error", message: error instanceof Error ? error.message : "Preview did not load" });
        }
    };
}
//# sourceMappingURL=preview-engine.js.map