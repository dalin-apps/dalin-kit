/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canCopyVideoFrame, copyFile, copyVideoFrame, CopyError, dataUrlBlob, drawPng, readMediaBlob } from "./media-copy.js";

const written: Array<Record<string, Blob | Promise<Blob>>> = [];
class FakeItem {
  static supports = (type: string) => type === "image/png" || type === "text/plain";
  constructor(readonly items: Record<string, Blob | Promise<Blob>>) {
    written.push(items);
  }
}

beforeEach(() => {
  written.length = 0;
  vi.stubGlobal("ClipboardItem", FakeItem);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { write: vi.fn(async () => {}) } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const answer = (body: string, type: string, status = 200) => vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body, { status, headers: { "content-type": type } }));

describe("reading the file", () => {
  it("reads base64 and percent-escaped data URLs byte for byte", async () => {
    const png = dataUrlBlob("data:image/png;base64,iVBORw0KGgo=");
    expect(png.type).toBe("image/png");
    expect([...new Uint8Array(await png.arrayBuffer())].slice(0, 4)).toEqual([0x89, 0x50, 0x4e, 0x47]);
    const text = dataUrlBlob("data:,a%89b#frag");
    expect([...new Uint8Array(await text.arrayBuffer())]).toEqual([0x61, 0x89, 0x62]);
    expect(() => dataUrlBlob("data:image/png;base64")).toThrow(CopyError);
  });

  it("names a failed fetch and refuses a web page where a file was expected", async () => {
    answer("nope", "text/plain", 404);
    await expect(readMediaBlob("https://files.test/a.png")).rejects.toThrow("The file didn't load (HTTP 404)");
    answer("<html>", "text/html");
    await expect(readMediaBlob("https://files.test/a.png")).rejects.toThrow("The link gave a web page, not the file");
  });
});

describe("copying a file", () => {
  it("copies text as plain text", async () => {
    answer("Verse one", "text/plain");
    await copyFile("https://files.test/lyrics.txt", "text/plain");
    expect(Object.keys(written[0]!)).toEqual(["text/plain"]);
    expect(await (await written[0]!["text/plain"]!).text()).toBe("Verse one");
  });

  it("refuses a kind the clipboard can't hold, with a one-line reason", async () => {
    answer("%PDF", "application/pdf");
    await expect(copyFile("https://files.test/plot.pdf")).rejects.toThrow("This kind of file can't be copied, download it instead");
    expect(written).toHaveLength(0);
  });

  it("says why a page without the clipboard can't copy", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    answer("x", "text/plain");
    await expect(copyFile("https://files.test/a.txt", "text/plain")).rejects.toThrow("Copying needs a secure page, download it instead");
  });
});

describe("pictures and frames", () => {
  it("refuses a picture with no size and one too large to draw", async () => {
    const empty = { naturalWidth: 0, naturalHeight: 0, ownerDocument: document } as HTMLImageElement;
    await expect(drawPng(empty)).rejects.toThrow("Nothing to copy yet");
    const huge = { naturalWidth: 10_000, naturalHeight: 10_000, ownerDocument: document } as HTMLImageElement;
    await expect(drawPng(huge)).rejects.toThrow("Too large to copy, download it instead");
  });

  it("copies a frame only when there is one it may draw", async () => {
    const video = (over: Partial<HTMLVideoElement>) => ({ error: null, readyState: 4, videoWidth: 640, videoHeight: 360, crossOrigin: null, currentSrc: "blob:x", ownerDocument: document, ...over }) as HTMLVideoElement;
    expect(canCopyVideoFrame(null)).toBe(false);
    expect(canCopyVideoFrame(video({ readyState: 1 }))).toBe(false);
    expect(canCopyVideoFrame(video({}))).toBe(true);
    expect(canCopyVideoFrame(video({ currentSrc: "https://elsewhere.test/v.mp4" }))).toBe(false);
    expect(canCopyVideoFrame(video({ currentSrc: "https://elsewhere.test/v.mp4", crossOrigin: "anonymous" }))).toBe(true);
    expect(canCopyVideoFrame(video({ currentSrc: `${location.origin}/v.mp4` }))).toBe(true);
    await expect(copyVideoFrame(video({ readyState: 0 }))).rejects.toThrow("This frame can't be copied");
  });
});
