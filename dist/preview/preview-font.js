/**
 * What the font preview needs besides the browser's FontFace (0.37): the
 * family's own name from a TrueType or OpenType file, the waterfall's sizes
 * and the glyphs the grid shows.
 */
export const FONT_SIZES = [12, 14, 16, 20, 24, 32, 48, 64];
export const FONT_SAMPLE = "Sphinx of black quartz, judge my vow.";
export const FONT_GLYPHS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", ..."&@#%?!.,:;'\"()[]{}/\\*+-=<>$€£¥"];
/** Where the `name` table starts, or -1. WOFF and WOFF2 compress their tables, so they have none to read. */
function nameTable(view) {
    const tag = view.getUint32(0);
    // 0x00010000 TrueType, "OTTO" CFF, "true" old Apple TrueType.
    if (tag !== 0x00010000 && tag !== 0x4f54544f && tag !== 0x74727565)
        return -1;
    const tables = view.getUint16(4);
    for (let i = 0; i < tables && 28 + i * 16 <= view.byteLength; i++) {
        if (view.getUint32(12 + i * 16) === 0x6e616d65)
            return view.getUint32(12 + i * 16 + 8);
    }
    return -1;
}
/** One name record's words: UTF-16BE on the Windows and Unicode platforms, Mac Roman (close enough to Latin-1 for a name) on the Mac. */
function nameText(platform, raw) {
    if (platform === 3 || platform === 0)
        return new TextDecoder("utf-16be").decode(raw);
    return platform === 1 ? new TextDecoder("latin1").decode(raw) : null;
}
/**
 * The name a .ttf or .otf gives itself: its full name (name ID 4), else
 * its family (ID 1). Null for WOFF and WOFF2 and for a file with no name
 * table.
 */
export function fontName(bytes) {
    if (bytes.length < 12)
        return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const table = nameTable(view);
    if (table < 0 || table + 6 > bytes.length)
        return null;
    const count = view.getUint16(table + 2);
    const strings = table + view.getUint16(table + 4);
    const found = new Map();
    for (let at = table + 6; at < table + 6 + count * 12 && at + 12 <= bytes.length; at += 12) {
        const id = view.getUint16(at + 6);
        const offset = strings + view.getUint16(at + 10);
        const raw = bytes.subarray(offset, offset + view.getUint16(at + 8));
        const text = (id === 1 || id === 4) && !found.has(id) ? nameText(view.getUint16(at), raw) : null;
        if (text)
            found.set(id, text);
    }
    return found.get(4) || found.get(1) || null;
}
//# sourceMappingURL=preview-font.js.map