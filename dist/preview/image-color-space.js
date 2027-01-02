/**
 * Which colour space a picture was made in (0.43), so the marked copy is
 * drawn and written in the same one. A phone's photo is often Display P3,
 * and a copy drawn on an sRGB canvas would lose the colours outside sRGB.
 *
 * A picture is Display P3 when its ICC profile's red, green and blue
 * primaries are P3's, or when a PNG's cICP chunk names P3. Everything else
 * is drawn in sRGB, which is what a browser assumes for a picture with no
 * profile.
 */
/** Read no further than this into a file, and inflate a profile no bigger. */
const HEAD_BYTES = 1024 * 1024;
/** Display P3's primaries as an ICC profile stores them: XYZ, adapted to D50. */
const P3_PRIMARIES = [
    { tag: "rXYZ", xyz: [0.5151, 0.2412, -0.0011] },
    { tag: "gXYZ", xyz: [0.292, 0.6922, 0.0419] },
    { tag: "bXYZ", xyz: [0.1571, 0.0666, 0.7841] },
];
const fourCC = (bytes, at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
/** Whether an ICC profile's three primaries are Display P3's, each to within 0.005. */
export function iccIsDisplayP3(profile) {
    if (profile.length < 132)
        return false;
    const view = new DataView(profile.buffer, profile.byteOffset, profile.byteLength);
    const count = Math.min(view.getUint32(128), Math.floor((profile.length - 132) / 12));
    let matched = 0;
    for (let i = 0; i < count; i++) {
        const entry = 132 + i * 12;
        const primary = P3_PRIMARIES.find(({ tag }) => tag === fourCC(profile, entry));
        if (!primary)
            continue;
        const at = view.getUint32(entry + 4);
        if (at + 20 > profile.length || fourCC(profile, at) !== "XYZ ")
            return false;
        for (let axis = 0; axis < 3; axis++) {
            const value = view.getInt32(at + 8 + axis * 4) / 65536;
            if (Math.abs(value - primary.xyz[axis]) > 0.005)
                return false;
        }
        matched++;
    }
    return matched === P3_PRIMARIES.length;
}
/** Fill bytes, and the markers that carry no length: TEM and the restarts. */
const bare = (marker) => marker === 0xff || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
/** A JPEG's header segments, up to its first scan: each marker with its body. */
function* jpegSegments(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let at = 2;
    while (at + 4 <= bytes.length && bytes[at] === 0xff) {
        const marker = bytes[at + 1];
        if (bare(marker)) {
            at += marker === 0xff ? 1 : 2;
            continue;
        }
        // Start of scan or end of image: the headers are over.
        const end = at + 2 + view.getUint16(at + 2);
        if (marker === 0xda || marker === 0xd9 || end < at + 4 || end > bytes.length)
            return;
        yield { marker, body: bytes.subarray(at + 4, end) };
        at = end;
    }
}
const ICC_SIGNATURE = "ICC_PROFILE\0";
/** A JPEG's profile, put back together from its APP2 chunks in their numbered order. */
export function jpegProfile(bytes) {
    const chunks = [];
    let total = 0;
    for (const { marker, body } of jpegSegments(bytes)) {
        if (marker !== 0xe2 || body.length <= 14 || String.fromCharCode(...body.subarray(0, 12)) !== ICC_SIGNATURE)
            continue;
        const sequence = body[12];
        const of = body[13];
        const fits = sequence >= 1 && sequence <= of && (total === 0 || of === total);
        if (!fits || chunks[sequence - 1])
            continue;
        total = of;
        chunks[sequence - 1] = body.subarray(14);
    }
    if (total === 0 || chunks.filter(Boolean).length < total)
        return null;
    return join(chunks);
}
function join(parts) {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.length;
    }
    return out;
}
/** A WebP's ICCP chunk. */
function webpProfile(bytes) {
    if (bytes.length < 12 || fourCC(bytes, 8) !== "WEBP")
        return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let at = 12; at + 8 <= bytes.length;) {
        const length = view.getUint32(at + 4, true);
        const data = at + 8;
        if (data + length > bytes.length)
            return null;
        if (fourCC(bytes, at) === "ICCP")
            return bytes.subarray(data, data + length);
        at = data + length + (length % 2);
    }
    return null;
}
/** A PNG's chunks before its pixels. */
function* pngChunks(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let at = 8; at + 8 <= bytes.length;) {
        const length = view.getUint32(at);
        const type = fourCC(bytes, at + 4);
        const start = at + 8;
        if (type === "IDAT" || type === "PLTE" || start + length > bytes.length)
            return;
        yield { type, data: bytes.subarray(start, start + length) };
        at = start + length + 4;
    }
}
/** An iCCP chunk's compressed profile: after a name of 1 to 79 bytes, a zero, and the method (0, zlib). */
function iccpProfile(data) {
    const zero = data.subarray(0, 80).indexOf(0);
    return zero > 0 && data[zero + 1] === 0 ? data.subarray(zero + 2) : null;
}
/**
 * What a PNG says of its colours before its pixels: a cICP chunk, which
 * wins when it is there (the PNG third edition's rule), or an iCCP chunk's
 * compressed profile.
 */
function pngColorChunks(bytes) {
    let cicpPrimaries = null;
    let iccp = null;
    for (const { type, data } of pngChunks(bytes)) {
        if (type === "cICP" && data.length === 4)
            cicpPrimaries ??= data[0];
        else if (type === "iCCP")
            iccp ??= iccpProfile(data);
    }
    return { cicpPrimaries, iccp };
}
async function inflate(deflated) {
    if (typeof DecompressionStream !== "function")
        return null;
    const reader = new Blob([deflated]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
    const parts = [];
    let size = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            size += value.length;
            // A real profile is a few KB. Anything this big is not one.
            if (size > HEAD_BYTES)
                return null;
            parts.push(value);
        }
    }
    catch {
        return null;
    }
    finally {
        void reader.cancel().catch(() => { });
    }
    return join(parts);
}
/** The colour space to draw and write `file` in: "display-p3" or "srgb". */
export async function readColorSpace(file) {
    const bytes = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
    if (bytes.length < 16)
        return "srgb";
    let profile = null;
    if (bytes[0] === 0xff && bytes[1] === 0xd8)
        profile = jpegProfile(bytes);
    else if (fourCC(bytes, 0) === "RIFF")
        profile = webpProfile(bytes);
    else if (bytes[0] === 0x89 && fourCC(bytes, 1).startsWith("PNG")) {
        const { cicpPrimaries, iccp } = pngColorChunks(bytes);
        // 12 is SMPTE EG 432-1, Display P3's primaries.
        if (cicpPrimaries !== null)
            return cicpPrimaries === 12 ? "display-p3" : "srgb";
        profile = iccp ? await inflate(iccp) : null;
    }
    return profile && iccIsDisplayP3(profile) ? "display-p3" : "srgb";
}
//# sourceMappingURL=image-color-space.js.map