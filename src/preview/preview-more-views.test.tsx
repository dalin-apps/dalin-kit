/**
 * @vitest-environment jsdom
 *
 * The kinds 0.37 adds, drawn by PreviewBody. jsdom has no Worker, so the
 * engine runs in the page, and fetch answers from the fixtures.
 */
import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { all, mount, one, settle, withDom } from "../../test/dom.js";
import { PreviewBody } from "./index.js";
import { groupBlocks } from "./preview-more-views.js";

withDom();

const files = new Map<string, Uint8Array>();
const realFetch = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = (async (url: string) => {
    const body = files.get(String(url));
    return body ? new Response(body.slice()) : new Response("missing", { status: 404 });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  files.clear();
});

const zip = async (entries: Record<string, string | Uint8Array>) => {
  const z = new JSZip();
  for (const [name, body] of Object.entries(entries)) z.file(name, body);
  return z.generateAsync({ type: "uint8array" });
};
/** Lets the in-page engine read, parse and hand back, over a few rounds. */
const wait = async (ready: () => boolean) => {
  for (let i = 0; i < 40 && !ready(); i++) await act(async () => settle(20));
};

describe("groupBlocks", () => {
  it("joins runs of list items into one list and leaves the rest in order", () => {
    expect(
      groupBlocks([
        { kind: "heading", level: 1, text: "A" },
        { kind: "item", text: "x" },
        { kind: "item", text: "y" },
        { kind: "paragraph", text: "B" },
        { kind: "item", text: "z" },
      ]),
    ).toEqual([
      { kind: "heading", level: 1, text: "A" },
      { kind: "list", items: ["x", "y"] },
      { kind: "paragraph", text: "B" },
      { kind: "list", items: ["z"] },
    ]);
  });
});

describe("the new kinds in PreviewBody", () => {
  it("draws an .odt's heading, list and table", async () => {
    files.set(
      "/run.odt",
      await zip({
        "content.xml": `<office:document-content><office:body><office:text><text:h text:outline-level="1">Run sheet</text:h><text:list><text:list-item><text:p>Mics</text:p></text:list-item></text:list><table:table><table:table-row><table:table-cell><text:p>Song</text:p></table:table-cell></table:table-row></table:table><text:p/></office:text></office:body></office:document-content>`,
      }),
    );
    await mount(<PreviewBody kind="odt" url="/run.odt" name="run.odt" />);
    await wait(() => Boolean(one(".mv-doc-md h1")));
    expect(one(".mv-doc-md h1")?.textContent).toBe("Run sheet");
    expect(one(".mv-doc-md li")?.textContent).toBe("Mics");
    expect(one(".mv-doc-md td")?.textContent).toBe("Song");
  });

  it("draws a database's tables with their column names and a note for the rest", async () => {
    files.set("/set.sqlite", new Uint8Array(readFileSync("test/fixtures/setlist.sqlite")));
    await mount(<PreviewBody kind="sqlite" url="/set.sqlite" name="set.sqlite" />);
    await wait(() => Boolean(one(".mv-doc-table")));
    expect(all(".mv-doc-tab").map((t) => t.textContent)).toEqual(["set list", "pairs"]);
    expect(all(".mv-doc-table thead th").map((t) => t.textContent).slice(1, 3)).toEqual(["id", "title"]);
    expect(one(".mv-doc-note--inline")?.textContent).toBe("Showing the first 200 of 500 rows");
  });

  it("steps through an EPUB's chapters", async () => {
    files.set(
      "/book.epub",
      await zip({
        "META-INF/container.xml": `<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>`,
        "book.opf": `<package><metadata><dc:title>The Sound Desk</dc:title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>`,
        "a.xhtml": "<html><head></head><body><p>Gain</p></body></html>",
        "b.xhtml": "<html><head></head><body><p>Monitors</p></body></html>",
      }),
    );
    await mount(<PreviewBody kind="epub" url="/book.epub" name="book.epub" />);
    await wait(() => Boolean(one("iframe")));
    expect(one(".mv-doc-pager-label")?.textContent).toBe("Chapter 1 of 2");
    expect(one<HTMLIFrameElement>("iframe")?.getAttribute("srcdoc")).toContain("Gain");
    expect(one<HTMLIFrameElement>("iframe")?.getAttribute("sandbox")).toBe("");
    await act(async () => one<HTMLButtonElement>('[aria-label="Next page"]')!.click());
    await wait(() => Boolean(one<HTMLIFrameElement>("iframe")?.getAttribute("srcdoc")?.includes("Monitors")));
    expect(one(".mv-doc-pager-label")?.textContent).toBe("Chapter 2 of 2");
  });

  it("draws RTF paragraphs and a notebook's cells", async () => {
    files.set("/old.rtf", new TextEncoder().encode("{\\rtf1 One\\par Two\\par}"));
    files.set("/n.ipynb", new TextEncoder().encode(JSON.stringify({ cells: [{ cell_type: "code", execution_count: 4, source: "x = 1", outputs: [] }] })));
    await mount(
      <>
        <PreviewBody kind="rtf" url="/old.rtf" name="old.rtf" />
        <PreviewBody kind="ipynb" url="/n.ipynb" name="n.ipynb" />
      </>,
    );
    await wait(() => Boolean(one(".mv-nb-code")) && all(".mv-doc-md--plain p").length > 0);
    expect(all(".mv-doc-md--plain p").map((p) => p.textContent)).toEqual(["One", "Two"]);
    expect(one(".mv-nb-count")?.textContent).toBe("[4]");
    expect(one(".mv-nb-code")?.textContent).toBe("x = 1");
  });

  it("shows the file's own failure for a kind that fails to read", async () => {
    files.set("/bad.sqlite", new TextEncoder().encode("not a database at all, just words"));
    await mount(<PreviewBody kind="sqlite" url="/bad.sqlite" name="bad.sqlite" />);
    await wait(() => one(".mv-doc-note")?.textContent === "Not a SQLite database");
    expect(one(".mv-doc-note")?.textContent).toBe("Not a SQLite database");
  });
});
