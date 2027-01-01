/**
 * Copying a picture, a video's frame or a file (0.38), from T3 Code's
 * MediaActions and mediaContent. Each helper throws a `CopyError` whose
 * message fits on one line, for the toast that appears on the control
 * that failed (see `showAnchoredToast` in the components).
 */

/** A copy that failed, with a message short enough for a one-line toast. */
export class CopyError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "CopyError";
  }
}

/** The most pixels a copy draws: past it a canvas runs out of memory. */
export const MAX_COPY_PIXELS = 64_000_000;

/** Whether this page may write pictures to the clipboard: a secure page with `ClipboardItem`. */
export function canCopyMedia(): boolean {
  return typeof window !== "undefined" && window.isSecureContext !== false && typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
}

// A data URL's percent escapes are raw bytes, not UTF-8, so `%89` stays one byte.
function percentBytes(payload: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < payload.length; i++) {
    const hex = payload[i] === "%" ? payload.slice(i + 1, i + 3) : "";
    if (/^[0-9a-f]{2}$/i.test(hex)) {
      out.push(parseInt(hex, 16));
      i += 2;
    } else out.push(...new TextEncoder().encode(payload[i]!));
  }
  return Uint8Array.from(out);
}

/** A data URL's bytes and type, read here: a page's policy may refuse `fetch` on `data:`. */
export function dataUrlBlob(src: string): Blob {
  const url = src.split("#", 1)[0]!;
  const comma = url.indexOf(",");
  if (comma < 0) throw new CopyError("This picture couldn't be read");
  const header = url.slice(5, comma);
  const payload = url.slice(comma + 1);
  const type = header.split(";", 1)[0]!.trim() || "text/plain";
  try {
    const bytes = /;\s*base64\s*$/i.test(header) ? Uint8Array.from(atob(decodeURIComponent(payload)), (c) => c.charCodeAt(0)) : percentBytes(payload);
    return new Blob([bytes as Uint8Array<ArrayBuffer>], { type });
  } catch (cause) {
    throw new CopyError("This picture couldn't be read", { cause });
  }
}

/** A file's bytes by URL. A page where a file was expected (a sign-in, an error) is refused. */
export async function readMediaBlob(src: string): Promise<Blob> {
  if (/^data:/i.test(src)) return dataUrlBlob(src);
  const response = await fetch(src).catch(() => null);
  if (!response?.ok) throw new CopyError(response ? `The file didn't load (HTTP ${response.status})` : "The file didn't load");
  const blob = await response.blob();
  if (blob.type.split(";", 1)[0] === "text/html") throw new CopyError("The link gave a web page, not the file");
  return blob;
}

/** Draws a picture or a video's current frame to PNG. */
export function drawPng(source: HTMLImageElement | HTMLVideoElement): Promise<Blob> {
  const [width, height] = "videoWidth" in source ? [source.videoWidth, source.videoHeight] : [source.naturalWidth, source.naturalHeight];
  if (width <= 0 || height <= 0) return Promise.reject(new CopyError("Nothing to copy yet"));
  if (width * height > MAX_COPY_PIXELS) return Promise.reject(new CopyError("Too large to copy, download it instead"));
  const canvas = source.ownerDocument.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.reject(new CopyError("This browser can't copy pictures"));
  context.drawImage(source, 0, 0);
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((png) => (png ? resolve(png) : reject(new CopyError("This picture couldn't be copied"))), "image/png");
    } catch (cause) {
      // A picture from another site without CORS taints the canvas.
      reject(new CopyError("This site doesn't allow copying the picture", { cause }));
    }
  });
}

/** A picture by URL as PNG: PNGs as they are, anything else drawn once. */
export async function mediaPng(src: string): Promise<Blob> {
  const blob = await readMediaBlob(src);
  if (blob.type.split(";", 1)[0] === "image/png") return blob;
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch((cause: unknown) => {
      throw new CopyError("This picture couldn't be read", { cause });
    });
    return await drawPng(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Writes one clipboard item. The blob goes in as a promise, so Safari
 * still counts the click that asked for it while the bytes load.
 */
async function writeItem(type: string, blob: Promise<Blob>): Promise<void> {
  if (!canCopyMedia()) throw new CopyError("Copying needs a secure page, download it instead");
  try {
    await navigator.clipboard.write([new ClipboardItem({ [type]: blob })]);
  } catch (error) {
    await blob; // A failed read names the real reason.
    throw error instanceof CopyError ? error : new CopyError("The clipboard refused this copy", { cause: error });
  }
}

/** Copies a picture as PNG: by URL, or an `<img>` already on the page. */
export function copyImage(source: string | HTMLImageElement): Promise<void> {
  const png = typeof source === "string" ? mediaPng(source) : source.complete ? drawPng(source) : mediaPng(source.currentSrc || source.src);
  return writeItem("image/png", png);
}

/**
 * Whether a video's frame can be drawn: it has a frame, no error, and
 * comes from this site or allows CORS, since another site's video taints
 * the canvas.
 */
export function canCopyVideoFrame(video: HTMLVideoElement | null): boolean {
  if (!video || video.error || video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) return false;
  if (video.crossOrigin !== null || !/^https?:/i.test(video.currentSrc)) return true;
  return new URL(video.currentSrc).origin === video.ownerDocument.location.origin;
}

/** Copies the frame a video is on, as PNG. */
export function copyVideoFrame(video: HTMLVideoElement): Promise<void> {
  if (!canCopyVideoFrame(video)) return Promise.reject(new CopyError("This frame can't be copied"));
  return writeItem("image/png", drawPng(video));
}

const supports = (type: string) => {
  const check = (ClipboardItem as { supports?: (type: string) => boolean }).supports;
  return check ? check(type) : type === "image/png" || type.startsWith("text/");
};

/**
 * Copies a file as the clipboard can hold it. A browser can put only some
 * types there: PNG and text go as they are, any other picture as PNG, and
 * any other file is refused with a message that says to download it.
 */
export async function copyFile(src: string, type = ""): Promise<void> {
  const kind = type.split(";", 1)[0]!.trim().toLowerCase();
  if (kind.startsWith("image/") && kind !== "image/png" && kind !== "image/svg+xml") return copyImage(src);
  const blob = readMediaBlob(src);
  const actual = kind || (await blob).type.split(";", 1)[0]!;
  if (actual.startsWith("text/") || actual === "application/json") return writeItem("text/plain", blob.then((b) => b.slice(0, b.size, "text/plain")));
  if (typeof ClipboardItem !== "undefined" && supports(actual)) return writeItem(actual, blob);
  throw new CopyError("This kind of file can't be copied, download it instead");
}
