import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { epubChapter, readEpub, resolvePath } from "./preview-epub.js";
import { fontName } from "./preview-font.js";
import { renderMermaid } from "./preview-mermaid.js";
import { readNotebook } from "./preview-notebook.js";
import { readOdp, readOds, readOdt } from "./preview-odf.js";
import { rtfParagraphs } from "./preview-rtf.js";

describe("rtf", () => {
  it("keeps the words and paragraphs and drops tables of fonts and colours", () => {
    const rtf = String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Times;}}{\colortbl;\red0\green0\blue0;}{\*\generator Word;}
\pard Stage plot\par
Mics 1\tab 4\line Keys \'e9 left\par
\u8364? per hour, caf\u233?s{\*\bkmkstart x} done\par}`;
    expect(rtfParagraphs(rtf)).toEqual(["Stage plot", "Mics 1\t4", "Keys é left", "€ per hour, cafés done"]);
  });

  it("refuses a file that isn't RTF", () => {
    expect(() => rtfParagraphs("hello")).toThrow("Not an RTF document");
  });
});

describe("notebooks", () => {
  it("reads markdown, code with its count, text and picture outputs, and errors without colour codes", () => {
    const book = readNotebook(
      JSON.stringify({
        metadata: { language_info: { name: "python" } },
        cells: [
          { cell_type: "markdown", source: ["# Takes\n", "Three runs."] },
          {
            cell_type: "code",
            execution_count: 2,
            source: "print(1)",
            outputs: [
              { output_type: "stream", name: "stdout", text: ["1\n"] },
              { output_type: "display_data", data: { "image/png": "iVBORw0KGgo=\n", "text/plain": "<Figure>" } },
              { output_type: "execute_result", data: { "text/html": "<b>x</b>", "text/plain": "'x'" } },
              { output_type: "error", ename: "ValueError", evalue: "bad", traceback: ["\u001b[31mValueError\u001b[0m: bad"] },
            ],
          },
        ],
      }),
    );
    expect(book.language).toBe("python");
    expect(book.cells[0]).toEqual({ kind: "markdown", source: "# Takes\nThree runs.", count: null, outputs: [] });
    expect(book.cells[1]!.count).toBe(2);
    expect(book.cells[1]!.outputs).toEqual([
      { kind: "text", text: "1\n", error: false },
      { kind: "image", src: "data:image/png;base64,iVBORw0KGgo=" },
      { kind: "text", text: "'x'" },
      { kind: "text", text: "ValueError: bad", error: true },
    ]);
  });

  it("says when a notebook is not JSON", () => {
    expect(() => readNotebook("{")).toThrow("isn't valid JSON");
  });
});

const office = (body: string) => `<?xml version="1.0"?><office:document-content xmlns:office="o" xmlns:text="t" xmlns:table="ta" xmlns:draw="d"><office:body>${body}</office:body></office:document-content>`;

describe("OpenDocument", () => {
  it("reads an .odt's headings, paragraphs, lists and tables in order", () => {
    const xml = office(`<office:text><text:h text:outline-level="2">Run sheet</text:h><text:p>Doors at<text:s text:c="2"/>6 &amp; start<text:tab/>7</text:p>
      <text:list><text:list-item><text:p>Mics</text:p></text:list-item><text:list-item><text:p>Keys</text:p></text:list-item></text:list>
      <table:table><table:table-row><table:table-cell><text:p>Song</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"><text:p>D</text:p></table:table-cell></table:table-row></table:table></office:text>`);
    expect(readOdt(xml)).toEqual([
      { kind: "heading", level: 2, text: "Run sheet" },
      { kind: "paragraph", text: "Doors at  6 & start\t7" },
      { kind: "item", text: "Mics" },
      { kind: "item", text: "Keys" },
      { kind: "table", rows: [["Song", "D", "D"]] },
    ]);
  });

  it("reads an .ods's sheets and trims the padding out to the edge", () => {
    const xml = office(`<office:spreadsheet><table:table table:name="Budget"><table:table-row><table:table-cell><text:p>Item</text:p></table:table-cell><table:table-cell><text:p>Cost</text:p></table:table-cell><table:table-cell table:number-columns-repeated="1000"/></table:table-row>
      <table:table-row><table:table-cell><text:p>Cables</text:p></table:table-cell><table:table-cell><text:p>40</text:p></table:table-cell></table:table-row><table:table-row table:number-rows-repeated="1000"><table:table-cell table:number-columns-repeated="1000"/></table:table-row></table:table><table:table table:name="Empty"/></office:spreadsheet>`);
    expect(readOds(xml)).toEqual([
      { name: "Budget", rows: [["Item", "Cost"], ["Cables", "40"]], columns: 2 },
      { name: "Empty", rows: [], columns: 0 },
    ]);
  });

  it("reads an .odp's slides and leaves out the speaker notes", () => {
    const xml = office(`<office:presentation><draw:page draw:name="Intro"><draw:frame><draw:text-box><text:p>Welcome</text:p><text:p>Sunday</text:p></draw:text-box></draw:frame><presentation:notes><text:p>Say hi</text:p></presentation:notes></draw:page><draw:page draw:name="Songs"/></office:presentation>`);
    expect(readOdp(xml)).toEqual([
      { title: "Intro", lines: ["Welcome", "Sunday"] },
      { title: "Songs", lines: [] },
    ]);
  });
});

describe("epub", () => {
  it("resolves links inside the book and refuses ones that leave it", () => {
    expect(resolvePath("OEBPS/text/ch1.xhtml", "../images/cover.png")).toBe("OEBPS/images/cover.png");
    expect(resolvePath("OEBPS/ch1.xhtml", "../../etc/passwd")).toBeNull();
    expect(resolvePath("OEBPS/ch1.xhtml", "https://example.com/a.png")).toBeNull();
  });

  it("reads the spine in order and writes a chapter that stands alone", async () => {
    const zip = new JSZip();
    zip.file("META-INF/container.xml", `<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`);
    zip.file(
      "OEBPS/content.opf",
      `<package><metadata><dc:title>Stage &amp; Sound</dc:title></metadata><manifest><item id="c2" href="two.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="one.xhtml" media-type="application/xhtml+xml"/><item id="css" href="book.css" media-type="text/css"/><item id="pic" href="img/mic.png" media-type="image/png"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`,
    );
    zip.file("OEBPS/one.xhtml", `<html><head><link rel="stylesheet" href="book.css"/><script>alert(1)</script></head><body><p>One</p><img src="img/mic.png"/><img src="http://tracker.test/x.png"/></body></html>`);
    zip.file("OEBPS/two.xhtml", `<html><head></head><body><p>Two</p></body></html>`);
    zip.file("OEBPS/book.css", `p { color: red } .bg { background: url(img/mic.png) } @import url(http://x.test/a.css);`);
    zip.file("OEBPS/img/mic.png", Uint8Array.of(1, 2, 3));
    const loaded = await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" }));
    const book = await readEpub(loaded);
    expect(book).toEqual({ title: "Stage & Sound", chapters: [{ path: "OEBPS/one.xhtml", title: "" }, { path: "OEBPS/two.xhtml", title: "" }] });
    const page = await epubChapter(loaded, "OEBPS/one.xhtml");
    expect(page).toContain("Content-Security-Policy");
    expect(page).not.toContain("<script");
    expect(page).toContain('src="data:image/png;base64,AQID"');
    expect(page).toContain('src=""');
    expect(page).toContain("p { color: red }");
    expect(page).toContain('url("data:image/png;base64,AQID")');
    expect(page).not.toContain("@import");
  });
});

describe("fonts", () => {
  it("reads a TrueType file's full name and gives up on WOFF", () => {
    const name = "Chapel Sans";
    const utf16 = Array.from(name).flatMap((c) => [0, c.charCodeAt(0)]);
    const bytes = new Uint8Array(12 + 16 + 6 + 12 + utf16.length);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x00010000);
    view.setUint16(4, 1);
    view.setUint32(12, 0x6e616d65);
    view.setUint32(12 + 8, 28);
    view.setUint16(28 + 2, 1);
    view.setUint16(28 + 4, 18);
    view.setUint16(34, 3);
    view.setUint16(34 + 6, 4);
    view.setUint16(34 + 8, utf16.length);
    view.setUint16(34 + 10, 0);
    bytes.set(utf16, 46);
    expect(fontName(bytes)).toBe("Chapel Sans");
    expect(fontName(new TextEncoder().encode("wOF2 and the rest"))).toBeNull();
  });
});

describe("mermaid", () => {
  it("renders a diagram to SVG and names the error in one that doesn't parse", async () => {
    const svg = await renderMermaid("flowchart LR\n  Mics --> Desk --> Stream");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("Desk");
    await expect(renderMermaid("flowchart LR\n  A -- B --")).rejects.toThrow(/^This diagram has an error: /);
  });
});
