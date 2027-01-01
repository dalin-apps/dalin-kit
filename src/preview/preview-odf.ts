/**
 * OpenDocument text, spreadsheets and presentations (0.37): LibreOffice's
 * .odt, .ods and .odp. Each is a zip with its body in `content.xml`. The
 * preview reads the words, the tables and the slides' text, and leaves out
 * styles and drawings.
 */
import type { Sheet } from "./preview-data.js";

export type DocBlock = { kind: "heading"; level: number; text: string } | { kind: "paragraph"; text: string } | { kind: "item"; text: string } | { kind: "table"; rows: string[][] };
export type OdfSlide = { title: string; lines: string[] };

const MAX_REPEAT = 256;
const MAX_ROWS = 10_000;

type Token = { close: boolean; name: string; attrs: string; empty: boolean } | { text: string };

type Stream = Iterable<Token>;

function* scan(xml: string): Generator<Token> {
  for (const m of xml.matchAll(/<(\/?)([\w:.-]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    if (m[5] !== undefined) yield { text: m[5] };
    else yield { close: m[1] === "/", name: m[2]!, attrs: m[3]!, empty: m[4] === "/" };
  }
}

/**
 * One pass over the tags that nested readers share: a reader that stops
 * early leaves the rest for its caller, where a bare generator would be
 * closed by the inner loop's break.
 */
function tokens(xml: string): Stream {
  const it = scan(xml);
  const shared: Iterator<Token> = { next: () => it.next(), return: () => ({ done: true, value: undefined }) };
  return { [Symbol.iterator]: () => shared };
}

const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()]!,
  );
const attr = (attrs: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(attrs)?.[1];

/** ODF's own spaces, tabs and line breaks inside a paragraph. */
const INLINE: Record<string, (attrs: string) => string> = {
  "text:s": (attrs) => " ".repeat(Math.min(MAX_REPEAT, Number(attr(attrs, "text:c") ?? 1))),
  "text:tab": () => "\t",
  "text:line-break": () => "\n",
};

/** How a tag moves the footnote depth: a note opens or closes, anything else leaves it. */
const noteStep = (t: { close: boolean; name: string; empty: boolean }) => (t.name !== "text:note" || t.empty ? 0 : t.close ? -1 : 1);

/** The text of a paragraph up to its closing tag. A footnote's text is left out of the line it marks. */
function paragraph(stream: Stream, close: string): string {
  let text = "";
  let notes = 0;
  for (const t of stream) {
    if ("text" in t) {
      if (notes === 0) text += decode(t.text);
      continue;
    }
    notes += noteStep(t);
    if (notes > 0 || t.name === "text:note") continue;
    if (t.close && t.name === close) break;
    if (!t.close) text += INLINE[t.name]?.(t.attrs) ?? "";
  }
  return text;
}

type Tag = Exclude<Token, { text: string }>;
const tags = function* (stream: Stream): Generator<Tag> {
  for (const t of stream) if (!("text" in t)) yield t;
};
/** An opening tag with a body: not a closing tag, and not `<x/>`. */
const opens = (t: Tag, ...names: string[]) => !t.close && !t.empty && names.includes(t.name);
/** The end of a tag's body: its closing tag, or the tag itself when it is `<x/>`. */
const ends = (t: Tag) => t.close || t.empty;
const repeat = (t: Tag, name: string) => Math.min(MAX_REPEAT, Number(attr(t.attrs, name) ?? 1));

/** Drops the empty cells and rows a sheet repeats out to its edge. */
function trimGrid(rows: string[][]): string[][] {
  const trimmed = rows.map((r) => {
    let end = r.length;
    while (end > 0 && r[end - 1] === "") end--;
    return r.slice(0, end);
  });
  while (trimmed.length && trimmed.at(-1)!.length === 0) trimmed.pop();
  return trimmed;
}

const CELLS = new Set(["table:table-cell", "table:covered-table-cell"]);

/** One row's cells, each repeated as the sheet says. */
function tableRow(stream: Stream): string[] {
  const row: string[] = [];
  let cell: string[] = [];
  let times = 1;
  for (const t of tags(stream)) {
    if (t.close && t.name === "table:table-row") break;
    if (opens(t, "text:p", "text:h")) cell.push(paragraph(stream, t.name));
    if (!CELLS.has(t.name)) continue;
    if (!t.close) [cell, times] = [[], repeat(t, "table:number-columns-repeated")];
    if (ends(t)) row.push(...Array<string>(times).fill(cell.join("\n")));
  }
  return row;
}

function table(stream: Stream): string[][] {
  const rows: string[][] = [];
  for (const t of tags(stream)) {
    if (t.close && t.name === "table:table") break;
    if (t.name !== "table:table-row" || t.close) continue;
    const row = t.empty ? [] : tableRow(stream);
    for (let i = repeat(t, "table:number-rows-repeated"); i > 0 && rows.length < MAX_ROWS; i--) rows.push(row);
  }
  return trimGrid(rows);
}

/** The blocks of an .odt: headings, paragraphs, list items and tables, in order. */
export function readOdt(xml: string): DocBlock[] {
  const blocks: DocBlock[] = [];
  let lists = 0;
  const stream = tokens(xml);
  for (const t of tags(stream)) {
    if (t.name === "text:list" && !t.empty) lists += t.close ? -1 : 1;
    else if (opens(t, "text:h")) blocks.push({ kind: "heading", level: Math.min(6, repeat(t, "text:outline-level")), text: paragraph(stream, t.name) });
    else if (opens(t, "text:p")) blocks.push({ kind: lists > 0 ? "item" : "paragraph", text: paragraph(stream, t.name) });
    else if (opens(t, "table:table")) blocks.push({ kind: "table", rows: table(stream) });
  }
  return blocks;
}

/** The sheets of an .ods, in the shape the Excel view draws. */
export function readOds(xml: string): Sheet[] {
  const sheets: Sheet[] = [];
  const stream = tokens(xml);
  for (const t of tags(stream)) {
    if (t.close || t.name !== "table:table") continue;
    const rows = t.empty ? [] : table(stream);
    sheets.push({ name: decode(attr(t.attrs, "table:name") ?? `Sheet ${sheets.length + 1}`), rows, columns: rows.reduce((n, r) => Math.max(n, r.length), 0) });
  }
  return sheets;
}

/** Skips to the end of the tag just opened. */
function skip(stream: Stream, name: string): void {
  for (const t of tags(stream)) if (t.close && t.name === name) return;
}

/** One slide's lines of text, leaving out its speaker notes. */
function slideLines(stream: Stream): string[] {
  const lines: string[] = [];
  for (const t of tags(stream)) {
    if (t.close && t.name === "draw:page") break;
    if (opens(t, "presentation:notes")) skip(stream, t.name);
    else if (opens(t, "text:p", "text:h")) lines.push(paragraph(stream, t.name));
  }
  return lines.filter((line) => line.trim());
}

/** The slides of an .odp: each page's name and the lines of text in its frames. */
export function readOdp(xml: string): OdfSlide[] {
  const slides: OdfSlide[] = [];
  const stream = tokens(xml);
  for (const t of tags(stream)) {
    if (t.name !== "draw:page" || t.close) continue;
    slides.push({ title: decode(attr(t.attrs, "draw:name") ?? `Slide ${slides.length + 1}`), lines: t.empty ? [] : slideLines(stream) });
  }
  return slides;
}
