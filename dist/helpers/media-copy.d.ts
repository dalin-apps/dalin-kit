/**
 * Copying a picture, a video's frame or a file (0.38), from T3 Code's
 * MediaActions and mediaContent. Each helper throws a `CopyError` whose
 * message fits on one line, for the toast that appears on the control
 * that failed (see `showAnchoredToast` in the components).
 */
/** A copy that failed, with a message short enough for a one-line toast. */
export declare class CopyError extends Error {
    constructor(message: string, options?: {
        cause?: unknown;
    });
}
/** The most pixels a copy draws: past it a canvas runs out of memory. */
export declare const MAX_COPY_PIXELS = 64000000;
/** Whether this page may write pictures to the clipboard: a secure page with `ClipboardItem`. */
export declare function canCopyMedia(): boolean;
/** A data URL's bytes and type, read here: a page's policy may refuse `fetch` on `data:`. */
export declare function dataUrlBlob(src: string): Blob;
/** A file's bytes by URL. A page where a file was expected (a sign-in, an error) is refused. */
export declare function readMediaBlob(src: string): Promise<Blob>;
/** Draws a picture or a video's current frame to PNG. */
export declare function drawPng(source: HTMLImageElement | HTMLVideoElement): Promise<Blob>;
/** A picture by URL as PNG: PNGs as they are, anything else drawn once. */
export declare function mediaPng(src: string): Promise<Blob>;
/** Copies a picture as PNG: by URL, or an `<img>` already on the page. */
export declare function copyImage(source: string | HTMLImageElement): Promise<void>;
/**
 * Whether a video's frame can be drawn: it has a frame, no error, and
 * comes from this site or allows CORS, since another site's video taints
 * the canvas.
 */
export declare function canCopyVideoFrame(video: HTMLVideoElement | null): boolean;
/** Copies the frame a video is on, as PNG. */
export declare function copyVideoFrame(video: HTMLVideoElement): Promise<void>;
/**
 * Copies a file as the clipboard can hold it. A browser can put only some
 * types there: PNG and text go as they are, any other picture as PNG, and
 * any other file is refused with a message that says to download it.
 */
export declare function copyFile(src: string, type?: string): Promise<void>;
//# sourceMappingURL=media-copy.d.ts.map