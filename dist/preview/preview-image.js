import { checkPixels, limitedBlob } from "./preview-data.js";
export function heicDimensions(bytes) {
    const view = new DataView(bytes);
    let found = false;
    for (let i = 4; i + 16 <= bytes.byteLength; i++) {
        if (view.getUint32(i) !== 0x69737065)
            continue;
        checkPixels(view.getUint32(i + 8), view.getUint32(i + 12));
        found = true;
    }
    if (!found)
        throw new Error("Image dimensions could not be read");
}
async function canvasToPng(width, height, draw) {
    if (typeof OffscreenCanvas !== "undefined") {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext("2d");
        if (!ctx)
            throw new Error("Canvas context unavailable");
        draw(ctx);
        return canvas.convertToBlob({ type: "image/png" });
    }
    if (typeof document !== "undefined") {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx)
            throw new Error("Canvas context unavailable");
        draw(ctx);
        return new Promise((resolve, reject) => {
            canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("Image encode failed"))), "image/png");
        });
    }
    throw new Error("Canvas unavailable for image decode");
}
export async function decodeImage(url, name, signal) {
    const blob = await limitedBlob(url, signal);
    if (/\.hei[cf]$/i.test(name)) {
        heicDimensions(await blob.arrayBuffer());
        const { heicTo } = await import("heic-to/next");
        const bitmap = await heicTo({ blob, type: "bitmap" });
        try {
            checkPixels(bitmap.width, bitmap.height);
            return await canvasToPng(bitmap.width, bitmap.height, (ctx) => ctx.drawImage(bitmap, 0, 0));
        }
        finally {
            bitmap.close();
        }
    }
    if (!/\.tiff?$/i.test(name))
        throw new Error("Image did not load");
    const { decode } = await import("tiff");
    const bytes = await blob.arrayBuffer();
    const [metadata] = decode(bytes, { ignoreImageData: true, pages: [0] });
    if (!metadata)
        throw new Error("Missing TIFF metadata");
    checkPixels(metadata.width, metadata.height);
    const [page] = decode(bytes, { pages: [0] });
    if (!page)
        throw new Error("Missing TIFF page");
    // 8-bit and 16-bit grey, grey with alpha, RGB and RGBA. Scanners and photo
    // exports often write 16 bits per sample, which reads one byte down here.
    const depth = page.bitsPerSample;
    const channels = page.components;
    if ((depth !== 8 && depth !== 16) || ![1, 2, 3, 4].includes(channels)) {
        throw new Error("Unsupported TIFF color format");
    }
    const shift = depth === 16 ? 8 : 0;
    const grey = channels <= 2;
    const alpha = channels === 2 || channels === 4;
    return canvasToPng(page.width, page.height, (context) => {
        const pixels = context.createImageData(page.width, page.height);
        const read = (at) => page.data[at] >> shift;
        for (let i = 0; i < page.width * page.height; i++) {
            const at = i * channels;
            pixels.data[i * 4] = read(at);
            pixels.data[i * 4 + 1] = read(grey ? at : at + 1);
            pixels.data[i * 4 + 2] = read(grey ? at : at + 2);
            pixels.data[i * 4 + 3] = alpha ? read(at + channels - 1) : 255;
        }
        context.putImageData(pixels, 0, 0);
    });
}
//# sourceMappingURL=preview-image.js.map