export const TEXT_BYTES = 16 * 1024 * 1024;
export const FIRST_BYTES = 16 * 1024;
export const MAX_PIXELS = 32_000_000;
const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
export const MAX_MEMBER_BYTES = 16 * 1024 * 1024;
export const PAGE_ROWS = 32;

export type ArchiveEntry = { name: string; size: number; modified: number; dir: boolean };
export type Sheet = { name: string; rows: string[][]; columns: number };
export type SlideShape = { x: number; y: number; width: number; height: number; text?: string; image?: Blob; size?: number };
export type Slide = { width: number; height: number; shapes: SlideShape[] };
export type TextPage = {
  start: number;
  lines: string[];
  rows: string[][];
  count: number;
  columns: number;
  cut: boolean;
  loading: boolean;
  markdown?: string;
};

type CsvState = { rows: string[][]; row: string[]; cell: string; quoted: boolean };

function pushCsvRow(s: CsvState): void {
  s.row.push(s.cell);
  s.rows.push(s.row);
  s.row = [];
  s.cell = "";
}

function stepCsvQuote(text: string, i: number, s: CsvState): number {
  if (s.quoted && text[i + 1] === '"') {
    s.cell += '"';
    return i + 1;
  }
  if (s.quoted || s.cell === "") s.quoted = !s.quoted;
  else s.cell += '"';
  return i;
}

function stepCsv(text: string, i: number, separator: string, s: CsvState): number {
  const c = text[i];
  if (c === '"') return stepCsvQuote(text, i, s);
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

export function csvRows(text: string, separator = ","): string[][] {
  const state: CsvState = { rows: [], row: [], cell: "", quoted: false };
  for (let i = 0; i < text.length; i++) {
    i = stepCsv(text, i, separator, state);
  }
  if (state.cell !== "" || state.row.length) pushCsvRow(state);
  return state.rows;
}

export function archiveChildren(entries: ArchiveEntry[], folder: string): ArchiveEntry[] {
  const children = new Map<string, ArchiveEntry>();
  for (const entry of entries) {
    if (!entry.name.startsWith(folder) || entry.name === folder) continue;
    const rest = entry.name.slice(folder.length);
    const slash = rest.indexOf("/");
    const child = slash < 0 ? entry : { ...entry, name: folder + rest.slice(0, slash + 1), dir: true, size: 0 };
    if (!children.has(child.name) || !child.dir) children.set(child.name, child);
  }
  return [...children.values()].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
}

export function safeMember(name: string): boolean {
  return !name.startsWith("/") && !name.includes("\\") && !name.split("/").some((p) => p === ".." || p === ".");
}

export function checkPixels(width: number, height: number): void {
  if (width <= 0 || height <= 0 || width * height > MAX_PIXELS) {
    throw new Error("Image exceeds the 32 MP preview limit");
  }
}

export async function limitedBlob(url: string, signal: AbortSignal, limit = MAX_ARCHIVE_BYTES): Promise<Blob> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error("File did not load");
  if (Number(response.headers.get("content-length")) > limit) {
    await response.body.cancel();
    throw new Error("File exceeds the preview limit");
  }
  const reader = response.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) throw new Error("File exceeds the preview limit");
      parts.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return new Blob(parts);
}
