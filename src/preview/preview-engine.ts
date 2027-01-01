import { csvRows, limitedBlob, PAGE_ROWS, type TextPage } from "./preview-data.js";
import { memberBlob, memberSize, openArchive, readPresentation, readWorkbook } from "./preview-office.js";
import { streamText } from "./preview-text.js";
import { isEncryptedOffice, PasswordError } from "./preview-lock.js";

type OpenRequest = { op: "text" | "zip" | "xlsx" | "pptx" | "docx" | "image"; url: string; name: string };
/** `unlock` retries a locked file with a password. The worker kept its bytes, so only the password travels. */
export type PreviewRequest = OpenRequest | { op: "page"; start: number } | { op: "member"; name: string } | { op: "unlock"; password: string };
/** `password` asks for one: the file is locked, or the last try was wrong. */
export type PreviewMessage = { type: "text"; page: TextPage } | { type: "result"; value: unknown } | { type: "error"; message: string } | { type: "password"; incorrect: boolean };

export function createPreviewEngine(send: (message: PreviewMessage) => void, signal: AbortSignal) {
  let lines: string[] = [], rows: string[][] = [], columns = 0, cut = false, loading = true, start = 0;
  let zip: Awaited<ReturnType<typeof openArchive>> | null = null;
  let markdown: string | undefined;
  /** A locked Office file waiting for its password, with the bytes already fetched. */
  let locked: { op: OpenRequest["op"]; bytes: Uint8Array } | null = null;
  const read = async (op: OpenRequest["op"], blob: Blob) => {
    zip = await openArchive(blob);
    switch (op) {
      case "zip": return Object.values(zip.files).map((e) => ({ name: e.name, size: memberSize(e), modified: e.date.getTime(), dir: e.dir }));
      case "xlsx": return readWorkbook(zip);
      case "pptx": return readPresentation(zip);
      default: return blob;
    }
  };
  const page = () => send({ type: "text", page: { start, lines: lines.slice(start, start + PAGE_ROWS).map((l) => l.slice(0, 32768)), rows: rows.slice(start, start + PAGE_ROWS), count: rows.length || lines.length, columns, cut, loading, markdown } });
  const result = (value: unknown) => {
    if (!signal.aborted) send({ type: "result", value });
  };

  const text = (request: OpenRequest) => {
    const csv = /\.(csv|tsv)$/i.test(request.name), md = /\.(md|markdown)$/i.test(request.name);
    return streamText(request.url, signal, (body, truncated, pending) => {
      if (signal.aborted) return;
      loading = pending; cut = truncated;
      if (csv) {
        rows = csvRows(body, /\.tsv$/i.test(request.name) ? "\t" : ",");
        columns = rows.reduce((n, r) => Math.max(n, r.length), 0);
      } else lines = body.split(/\r?\n/);
      if (md) { markdown = body.slice(0, 1024 * 1024); cut ||= body.length > markdown.length; }
      cut ||= lines.some((l) => l.length > 32768);
      page();
    });
  };
  const image = async (request: OpenRequest) => {
    const { decodeImage } = await import("./preview-image.js");
    send({ type: "result", value: await decodeImage(request.url, request.name, signal) });
  };
  const archive = async (request: OpenRequest) => {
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
  const unlock = async (password: string) => {
    if (!locked) return;
    const { decryptOffice } = await import("./preview-office-crypt.js");
    let opened: Uint8Array;
    try {
      opened = decryptOffice(locked.bytes, password);
    } catch (error) {
      if (!(error instanceof PasswordError)) throw error;
      send({ type: "password", incorrect: true });
      return;
    }
    const op = locked.op;
    locked = null;
    result(await read(op, new Blob([opened as Uint8Array<ArrayBuffer>])));
  };
  const member = async (name: string) => {
    if (!zip) throw new Error("Archive is not open");
    send({ type: "result", value: { name, blob: await memberBlob(zip, name) } });
  };

  const run = (request: PreviewRequest): Promise<void> | void => {
    switch (request.op) {
      case "page": start = request.start; return page();
      case "member": return member(request.name);
      case "unlock": return unlock(request.password);
      case "text": return text(request);
      case "image": return image(request);
      default: return archive(request);
    }
  };
  return async (request: PreviewRequest): Promise<void> => {
    try {
      await run(request);
    } catch (error) {
      if (!signal.aborted) send({ type: "error", message: error instanceof Error ? error.message : "Preview did not load" });
    }
  };
}
