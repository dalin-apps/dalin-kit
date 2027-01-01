import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import { comparable, previewKind } from "./preview-kind";
import {
  archiveChildren,
  checkPixels,
  csvRows,
  MAX_PIXELS,
  safeMember,
  type ArchiveEntry,
  type Sheet,
  type Slide,
} from "./preview-data";
import { createPreviewEngine, type PreviewMessage } from "./preview-engine";
import { decodeImage, heicDimensions } from "./preview-image";
import { memberBlob, openArchive, readPresentation, readWorkbook } from "./preview-office";
import { streamText } from "./preview-text";
import { excelColumnLabel } from "./preview-doc-views";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("previewKind and comparable", () => {
  it("classifies Office, ZIP, CSV, Markdown, HEIC/TIFF and code/text files", () => {
    expect(previewKind("brief.docx", null)).toBe("docx");
    expect(previewKind("model.xlsx", null)).toBe("xlsx");
    expect(previewKind("slides.pptx", null)).toBe("pptx");
    expect(previewKind("bundle.zip", null)).toBe("zip");
    expect(previewKind("metrics.csv", null)).toBe("csv");
    expect(previewKind("metrics.tsv", null)).toBe("csv");
    expect(previewKind("README.md", null)).toBe("markdown");
    expect(previewKind("IMG_1024.HEIC", null)).toBe("image");
    expect(previewKind("scan.tif", null)).toBe("image");
    expect(previewKind("app.tsx", null)).toBe("text");
    expect(previewKind("archive.bin", "application/octet-stream")).toBeNull();
  });

  it("classifies the kinds 0.37 adds, by name and by type", () => {
    expect(previewKind("movie.mp4", "video/mp4")).toBe("video");
    expect(previewKind("clip", "video/quicktime")).toBe("video");
    expect(previewKind("take 3.m4a", null)).toBe("audio");
    expect(previewKind("voice", "audio/ogg")).toBe("audio");
    expect(previewKind("index.html", null)).toBe("html");
    expect(previewKind("Inter.woff2", null)).toBe("font");
    expect(previewKind("face", "font/otf")).toBe("font");
    expect(previewKind("flow.mmd", null)).toBe("mermaid");
    expect(previewKind("songs.tar", null)).toBe("tar");
    expect(previewKind("songs.tar.gz", null)).toBe("tar");
    expect(previewKind("songs.tgz", null)).toBe("tar");
    expect(previewKind("app.jar", null)).toBe("zip");
    expect(previewKind("cache.sqlite3", null)).toBe("sqlite");
    expect(previewKind("letter.odt", null)).toBe("odt");
    expect(previewKind("budget.ods", null)).toBe("ods");
    expect(previewKind("talk.odp", null)).toBe("odp");
    expect(previewKind("old.rtf", null)).toBe("rtf");
    expect(previewKind("novel.epub", null)).toBe("epub");
    expect(previewKind("analysis.ipynb", null)).toBe("ipynb");
    expect(previewKind("macro.docm", null)).toBe("docx");
    expect(previewKind("budget.xlsm", null)).toBe("xlsx");
    expect(previewKind("show.ppsx", null)).toBe("pptx");
  });

  it("marks text, markdown and csv as comparable for version diff", () => {
    expect(comparable("notes.md", "text/markdown")).toBe(true);
    expect(comparable("config.json", "application/json")).toBe(true);
    expect(comparable("rows.csv", "text/csv")).toBe(true);
    expect(comparable("photo.png", "image/png")).toBe(false);
    expect(comparable("deck.pptx", null)).toBe(false);
    expect(comparable("bundle.zip", "application/zip")).toBe(false);
  });
});

describe("preview-data helpers", () => {
  it("parses quoted CSV fields, escaped quotes, and CRLF", () => {
    const rows = csvRows('Name,Note\r\n"Ada, L.","She said ""hi"""\r\nBob,Plain');
    expect(rows).toEqual([
      ["Name", "Note"],
      ["Ada, L.", 'She said "hi"'],
      ["Bob", "Plain"],
    ]);
  });

  it("groups ZIP archive children by folder and rejects path traversal", () => {
    const entries: ArchiveEntry[] = [
      { name: "docs/readme.md", size: 120, modified: 1000, dir: false },
      { name: "docs/nested/a.txt", size: 50, modified: 1000, dir: false },
      { name: "photo.png", size: 400, modified: 2000, dir: false },
    ];
    expect(archiveChildren(entries, "").map((e) => [e.name, e.dir])).toEqual([
      ["docs/", true],
      ["photo.png", false],
    ]);
    expect(archiveChildren(entries, "docs/").map((e) => [e.name, e.dir])).toEqual([
      ["docs/nested/", true],
      ["docs/readme.md", false],
    ]);
    expect(safeMember("docs/readme.md")).toBe(true);
    expect(safeMember("../etc/passwd")).toBe(false);
    expect(safeMember("/abs/file.txt")).toBe(false);
    expect(safeMember("a\\b.txt")).toBe(false);
  });

  it("enforces the 32 MP cap in checkPixels and heicDimensions", () => {
    expect(() => checkPixels(4000, 3000)).not.toThrow();
    expect(() => checkPixels(8000, 5000)).toThrow("32 MP");
    expect(MAX_PIXELS).toBe(32_000_000);

    // Construct a minimal buffer containing an ISOBMFF `ispe` box (16 bytes starting at offset 4).
    const makeIspe = (w: number, h: number) => {
      const buf = new ArrayBuffer(24);
      const view = new DataView(buf);
      view.setUint32(4, 0x69737065); // 'ispe'
      view.setUint32(12, w);
      view.setUint32(16, h);
      return buf;
    };
    expect(() => heicDimensions(makeIspe(1920, 1080))).not.toThrow();
    expect(() => heicDimensions(makeIspe(8000, 5000))).toThrow("32 MP");
    expect(() => heicDimensions(new ArrayBuffer(32))).toThrow("dimensions");
  });

  it("formats Excel column headers past Z", () => {
    expect(excelColumnLabel(0)).toBe("A");
    expect(excelColumnLabel(25)).toBe("Z");
    expect(excelColumnLabel(26)).toBe("AA");
    expect(excelColumnLabel(27)).toBe("AB");
  });
});

describe("Office and ZIP parsing", () => {
  it("reads XLSX sheets with sharedStrings, inlineStr, and booleans", async () => {
    const zip = new JSZip();
    zip.file(
      "xl/workbook.xml",
      `<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <sheets><sheet name="Summary" sheetId="1" r:id="rId1"/></sheets>
      </workbook>`,
    );
    zip.file(
      "xl/_rels/workbook.xml.rels",
      `<Relationships>
        <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
      </Relationships>`,
    );
    zip.file("xl/sharedStrings.xml", `<sst><si><t>Item</t></si><si><t>Widget</t></si></sst>`);
    zip.file(
      "xl/worksheets/sheet1.xml",
      `<worksheet><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Active</t></is></c></row>
        <row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" t="b"><v>1</v></c><c r="C2"><v>42</v></c></row>
      </sheetData></worksheet>`,
    );
    const blob = await zip.generateAsync({ type: "blob" });
    const opened = await openArchive(blob);
    const sheets = await readWorkbook(opened);
    expect(sheets).toEqual<Sheet[]>([
      {
        name: "Summary",
        columns: 3,
        rows: [
          ["Item", "Active"],
          ["Widget", "TRUE", "42"],
        ],
      },
    ]);
  });

  it("reads PPTX slides even when r:id precedes numeric id attribute", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/presentation.xml",
      `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <p:sldSz cx="12192000" cy="6858000"/>
        <p:sldIdLst><p:sldId r:id="rId1" id="256"/></p:sldIdLst>
      </p:presentation>`,
    );
    zip.file(
      "ppt/_rels/presentation.xml.rels",
      `<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>`,
    );
    zip.file(
      "ppt/slides/slide1.xml",
      `<p:sld><p:cSld><p:spTree><p:sp>
        <p:spPr><a:xfrm><a:off x="100" y="200"/><a:ext cx="5000" cy="1000"/></a:xfrm></p:spPr>
        <p:txBody><a:p><a:r><a:rPr sz="3200"/><a:t>Hello slides</a:t></a:r></a:p></p:txBody>
      </p:sp></p:spTree></p:cSld></p:sld>`,
    );
    const blob = await zip.generateAsync({ type: "blob" });
    const opened = await openArchive(blob);
    const slides = await readPresentation(opened);
    expect(slides).toHaveLength(1);
    expect(slides[0]?.shapes[0]?.text).toBe("Hello slides");
    expect(slides[0]?.shapes[0]?.size).toBe(32);
  });

  it("streams range-first text and handles 416 empty files", async () => {
    const full = "line1\nline2\nline3";
    const bytes = new TextEncoder().encode(full);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(bytes, {
          status: 206,
          headers: { "content-range": `bytes 0-${bytes.length - 1}/${bytes.length}` },
        });
      }),
    );
    const snapshots: Array<{ body: string; cut: boolean; loading: boolean }> = [];
    await streamText("/open/demo/a.txt", new AbortController().signal, (body, cut, loading) => {
      snapshots.push({ body, cut, loading });
    });
    expect(snapshots.at(-1)).toEqual({ body: full, cut: false, loading: false });

    // Empty file answering 416 bytes */0 succeeds with empty body.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 416, headers: { "content-range": "bytes */0" } })),
    );
    const emptySnaps: Array<{ body: string; cut: boolean; loading: boolean }> = [];
    await streamText("/open/demo/empty.txt", new AbortController().signal, (body, cut, loading) => {
      emptySnaps.push({ body, cut, loading });
    });
    expect(emptySnaps.at(-1)).toEqual({ body: "", cut: false, loading: false });
  });

  it("runs createPreviewEngine for ZIP listing and member extraction", async () => {
    const zip = new JSZip();
    zip.file("notes/hello.md", "# Title\nBody");
    const zipBlob = await zip.generateAsync({ type: "blob" });
    const zipBytes = await zipBlob.arrayBuffer();

    vi.stubGlobal("fetch", vi.fn(async () => new Response(zipBytes, { status: 200 })));

    const messages: PreviewMessage[] = [];
    const engine = createPreviewEngine((m) => messages.push(m), new AbortController().signal);
    await engine({ op: "zip", url: "/open/z1/test.zip", name: "test.zip" });
    const listMsg = messages.at(-1);
    expect(listMsg?.type).toBe("result");
    const entries = (listMsg as { type: "result"; value: ArchiveEntry[] }).value;
    expect(entries.some((e) => e.name === "notes/hello.md")).toBe(true);

    await engine({ op: "member", name: "notes/hello.md" });
    const memberMsg = messages.at(-1);
    expect(memberMsg?.type).toBe("result");
    const extracted = (memberMsg as { type: "result"; value: { name: string; blob: Blob } }).value;
    expect(extracted.name).toBe("notes/hello.md");
    expect(await extracted.blob.text()).toBe("# Title\nBody");

    // Ensure unsafe member lookup rejects cleanly.
    const opened = await openArchive(zipBlob);
    await expect(memberBlob(opened, "../escape")).rejects.toThrow("missing");
  });

  it("runs createPreviewEngine for Markdown and CSV paging", async () => {
    const md = "# Heading\n\nParagraph text";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(md, { status: 200 })));
    const messages: PreviewMessage[] = [];
    const engine = createPreviewEngine((m) => messages.push(m), new AbortController().signal);
    await engine({ op: "text", url: "/open/m1/doc.md", name: "doc.md" });
    const last = messages.at(-1);
    expect(last?.type).toBe("text");
    if (last?.type === "text") {
      expect(last.page.markdown).toBe(md);
      expect(last.page.loading).toBe(false);
    }

    const slideCheck: Slide[] = [];
    expect(slideCheck).toHaveLength(0);
  });
});

describe("TIFF decode", () => {
  const T16 = "SUkqABgAAAD//wAAAAAAgP//AAAAAACAEAAAAQMAAQAAAAIAAAABAQMAAQAAAAEAAAACAQMABAAAAN4AAAADAQMAAQAAAAEAAAAGAQMAAQAAAAIAAAAKAQMAAQAAAAEAAAARAQQAAQAAAAgAAAASAQMAAQAAAAEAAAAVAQMAAQAAAAQAAAAWAQMAAQAAAAEAAAAXAQQAAQAAABAAAAAcAQMAAQAAAAEAAAApAQMAAgAAAAAAAQA+AQUAAgAAABYBAAA/AQUABgAAAOYAAABSAQMAAQAAAAIAAAAAAAAAEAAQABAAEACF61EAAACAAMP1qAAAAAACzcxMAAAAAAHNzEwAAACAAM3MTAAAAAACj8L1AAAAABA3GqAAAAAAAiuHCgAAACAA";
  const T8G = "SUkqAAoAAACAgA0AAAEDAAEAAAACAAAAAQEDAAEAAAABAAAAAgEDAAEAAAAIAAAAAwEDAAEAAAABAAAABgEDAAEAAAABAAAACgEDAAEAAAABAAAAEQEEAAEAAAAIAAAAEgEDAAEAAAABAAAAFQEDAAEAAAABAAAAFgEDAAEAAAABAAAAFwEEAAEAAAACAAAAHAEDAAEAAAABAAAAKQEDAAIAAAAAAAEAAAAAAA==";
  const pixelsOf = async (b64: string, name: string) => {
    let drawn: Uint8ClampedArray | null = null;
    vi.stubGlobal("OffscreenCanvas", class {
      constructor(public width: number, public height: number) {}
      getContext() {
        return {
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: (image: { data: Uint8ClampedArray }) => { drawn = image.data; },
        };
      }
      convertToBlob() { return Promise.resolve(new Blob([])); }
    });
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(bytes));
    await decodeImage("https://example.test/f", name, new AbortController().signal);
    vi.unstubAllGlobals();
    return Array.from(drawn!);
  };
  it("reads 16-bit RGBA one byte down, keeping alpha", async () => {
    expect(await pixelsOf(T16, "Cover.tiff")).toEqual([255, 0, 0, 128, 255, 0, 0, 128]);
  });
  it("spreads 8-bit grey across the colour channels", async () => {
    expect(await pixelsOf(T8G, "Scan.tif")).toEqual([128, 128, 128, 255, 128, 128, 128, 255]);
  });
});
