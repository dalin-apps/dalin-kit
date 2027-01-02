/**
 * Telling a Display P3 picture from an sRGB one, in each container the
 * copy is written from: a JPEG's APP2 chunks, a PNG's iCCP or cICP, and a
 * WebP's ICCP.
 */
import { describe, expect, it } from "vitest";
import { iccIsDisplayP3, jpegProfile, readColorSpace } from "./image-color-space.js";

const P3 = [
  [0.5151, 0.2412, -0.0011],
  [0.292, 0.6922, 0.0419],
  [0.1571, 0.0666, 0.7841],
];
const SRGB = [
  [0.4361, 0.2225, 0.0139],
  [0.3851, 0.7169, 0.0971],
  [0.1431, 0.0606, 0.7141],
];

/** A bare ICC profile: the header, a tag table, and an XYZ tag for each primary. */
function profile(primaries: number[][]): Uint8Array {
  const tags = ["rXYZ", "gXYZ", "bXYZ"];
  const size = 132 + tags.length * 12 + tags.length * 20;
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, size);
  view.setUint32(128, tags.length);
  tags.forEach((tag, i) => {
    const entry = 132 + i * 12;
    const at = 132 + tags.length * 12 + i * 20;
    for (let c = 0; c < 4; c++) bytes[entry + c] = tag.charCodeAt(c);
    view.setUint32(entry + 4, at);
    view.setUint32(entry + 8, 20);
    "XYZ ".split("").forEach((ch, c) => (bytes[at + c] = ch.charCodeAt(0)));
    primaries[i]!.forEach((v, axis) => view.setInt32(at + 8 + axis * 4, Math.round(v * 65536)));
  });
  return bytes;
}

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

/** A JPEG's headers with the profile split over `parts` APP2 chunks, given out of order. */
function jpeg(icc: Uint8Array, parts = 1): Blob {
  const chunk = Math.ceil(icc.length / parts);
  const segments: number[][] = [];
  for (let i = 0; i < parts; i++) {
    const body = [...ascii("ICC_PROFILE\0"), i + 1, parts, ...icc.subarray(i * chunk, (i + 1) * chunk)];
    segments.push([0xff, 0xe2, ((body.length + 2) >> 8) & 255, (body.length + 2) & 255, ...body]);
  }
  segments.reverse();
  return new Blob([new Uint8Array([0xff, 0xd8, ...segments.flat(), 0xff, 0xda, 0, 2, 0, 0, 0, 0])]);
}

function pngChunk(type: string, data: number[]): number[] {
  return [...u32(data.length), ...ascii(type), ...data, 0, 0, 0, 0];
}
const PNG_HEAD = [0x89, ...ascii("PNG"), 0x0d, 0x0a, 0x1a, 0x0a, ...pngChunk("IHDR", new Array(13).fill(0))];
const png = (...chunks: number[][]) => new Blob([new Uint8Array([...PNG_HEAD, ...chunks.flat(), ...pngChunk("IDAT", [0, 0])])]);
async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const iccp = async (icc: Uint8Array) => pngChunk("iCCP", [...ascii("Display P3"), 0, 0, ...(await deflate(icc))]);

function webp(icc: Uint8Array): Blob {
  const le = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const body = [...ascii("WEBP"), ...ascii("VP8X"), ...le(10), ...new Array(10).fill(0), ...ascii("ICCP"), ...le(icc.length), ...icc];
  return new Blob([new Uint8Array([...ascii("RIFF"), ...le(body.length), ...body])]);
}

describe("iccIsDisplayP3", () => {
  it("knows P3's primaries, and sRGB's are not them", () => {
    expect(iccIsDisplayP3(profile(P3))).toBe(true);
    expect(iccIsDisplayP3(profile(SRGB))).toBe(false);
  });
  it("refuses a profile cut short", () => {
    expect(iccIsDisplayP3(profile(P3).subarray(0, 140))).toBe(false);
  });
});

describe("readColorSpace", () => {
  it("reads a JPEG's profile, put back together from its chunks in their numbered order", async () => {
    expect(await readColorSpace(jpeg(profile(P3)))).toBe("display-p3");
    expect(await readColorSpace(jpeg(profile(P3), 3))).toBe("display-p3");
    expect(await readColorSpace(jpeg(profile(SRGB)))).toBe("srgb");
    expect(jpegProfile(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]))).toBeNull();
  });
  it("inflates a PNG's iCCP profile", async () => {
    expect(await readColorSpace(png(await iccp(profile(P3))))).toBe("display-p3");
    expect(await readColorSpace(png(await iccp(profile(SRGB))))).toBe("srgb");
  });
  it("lets a PNG's cICP win over its iCCP", async () => {
    expect(await readColorSpace(png(pngChunk("cICP", [12, 13, 0, 1])))).toBe("display-p3");
    expect(await readColorSpace(png(pngChunk("cICP", [1, 13, 0, 1]), await iccp(profile(P3))))).toBe("srgb");
  });
  it("reads a WebP's ICCP chunk", async () => {
    expect(await readColorSpace(webp(profile(P3)))).toBe("display-p3");
  });
  it("calls a picture with no profile sRGB", async () => {
    expect(await readColorSpace(png())).toBe("srgb");
    expect(await readColorSpace(new Blob([new Uint8Array(4)]))).toBe("srgb");
  });
});
