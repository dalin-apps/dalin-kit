export const TEXT_BYTES = 16 * 1024 * 1024;
export const FIRST_BYTES = 16 * 1024;
export const MAX_PIXELS = 32_000_000;
const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
export const MAX_MEMBER_BYTES = 16 * 1024 * 1024;
export const PAGE_ROWS = 32;
function pushCsvRow(s) {
    s.row.push(s.cell);
    s.rows.push(s.row);
    s.row = [];
    s.cell = "";
}
function stepCsvQuote(text, i, s) {
    if (s.quoted && text[i + 1] === '"') {
        s.cell += '"';
        return i + 1;
    }
    if (s.quoted || s.cell === "")
        s.quoted = !s.quoted;
    else
        s.cell += '"';
    return i;
}
function stepCsv(text, i, separator, s) {
    const c = text[i];
    if (c === '"')
        return stepCsvQuote(text, i, s);
    if (s.quoted) {
        s.cell += c;
        return i;
    }
    if (c === separator) {
        s.row.push(s.cell);
        s.cell = "";
        return i;
    }
    if (c === "\n" || c === "\r") {
        pushCsvRow(s);
        return c === "\r" && text[i + 1] === "\n" ? i + 1 : i;
    }
    s.cell += c;
    return i;
}
export function csvRows(text, separator = ",") {
    const state = { rows: [], row: [], cell: "", quoted: false };
    for (let i = 0; i < text.length; i++) {
        i = stepCsv(text, i, separator, state);
    }
    if (state.cell !== "" || state.row.length)
        pushCsvRow(state);
    return state.rows;
}
export function archiveChildren(entries, folder) {
    const children = new Map();
    for (const entry of entries) {
        if (!entry.name.startsWith(folder) || entry.name === folder)
            continue;
        const rest = entry.name.slice(folder.length);
        const slash = rest.indexOf("/");
        const child = slash < 0 ? entry : { ...entry, name: folder + rest.slice(0, slash + 1), dir: true, size: 0 };
        if (!children.has(child.name) || !child.dir)
            children.set(child.name, child);
    }
    return [...children.values()].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
}
export function safeMember(name) {
    return !name.startsWith("/") && !name.includes("\\") && !name.split("/").some((p) => p === ".." || p === ".");
}
export function checkPixels(width, height) {
    if (width <= 0 || height <= 0 || width * height > MAX_PIXELS) {
        throw new Error("Image exceeds the 32 MP preview limit");
    }
}
export async function limitedBlob(url, signal, limit = MAX_ARCHIVE_BYTES) {
    const response = await fetch(url, { signal });
    if (!response.ok || !response.body)
        throw new Error("File did not load");
    if (Number(response.headers.get("content-length")) > limit) {
        await response.body.cancel();
        throw new Error("File exceeds the preview limit");
    }
    const reader = response.body.getReader();
    const parts = [];
    let size = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            size += value.length;
            if (size > limit)
                throw new Error("File exceeds the preview limit");
            parts.push(value);
        }
    }
    finally {
        await reader.cancel();
    }
    return new Blob(parts);
}
//# sourceMappingURL=preview-data.js.map