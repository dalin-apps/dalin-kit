/**
 * Tar archives, tar.gz and a lone .gz (0.37), from T3 Code's archive
 * preview: read in the worker with the browser's own gzip, so no library
 * comes with them.
 */
import { MAX_MEMBER_BYTES, safeMember } from "./preview-data.js";
const BLOCK = 512;
const MAX_ENTRIES = 20_000;
/** What a .gz may grow to once opened. */
const MAX_EXPANDED = 256 * 1024 * 1024;
const decoder = new TextDecoder();
const field = (bytes, from, length) => {
    const slice = bytes.subarray(from, from + length);
    const end = slice.indexOf(0);
    return decoder.decode(end < 0 ? slice : slice.subarray(0, end));
};
/** A header number: octal digits, or base-256 when the top bit is set (GNU, for sizes past 8 GB). */
const number = (bytes, from, length) => {
    if (bytes[from] & 0x80) {
        let n = bytes[from] & 0x7f;
        for (let i = 1; i < length; i++)
            n = n * 256 + bytes[from + i];
        return n;
    }
    return parseInt(field(bytes, from, length).trim() || "0", 8) || 0;
};
/** A pax header's records: "length key=value\n", over and over. */
function pax(body) {
    const out = {};
    const text = decoder.decode(body);
    for (let at = 0; at < text.length;) {
        const space = text.indexOf(" ", at);
        const length = parseInt(text.slice(at, space), 10);
        if (!(length > 0) || space < 0)
            break;
        const record = text.slice(space + 1, at + length - 1);
        const eq = record.indexOf("=");
        if (eq > 0)
            out[record.slice(0, eq)] = record.slice(eq + 1);
        at += length;
    }
    return out;
}
const isZeroBlock = (bytes, at) => bytes.subarray(at, at + BLOCK).every((b) => b === 0);
/** Whether the bytes start with a tar header: "ustar" at 257, or a checksum that adds up. */
export function isTar(bytes) {
    if (bytes.length < BLOCK)
        return false;
    if (field(bytes, 257, 5) === "ustar")
        return true;
    let sum = 0;
    for (let i = 0; i < BLOCK; i++)
        sum += i >= 148 && i < 156 ? 32 : bytes[i];
    return !isZeroBlock(bytes, 0) && sum === number(bytes, 148, 8);
}
/** One file or folder entry, or null for a link or a device, which a preview skips. */
function entry(bytes, at, type, size, pending) {
    const prefix = field(bytes, at + 345, 155);
    const base = field(bytes, at, 100);
    const name = (pending.pax.path ?? pending.longName ?? (prefix ? `${prefix}/${base}` : base)).replace(/^\.\//, "");
    const dir = type === "5" || name.endsWith("/");
    if (!dir && !"0\x007".includes(type))
        return null;
    if (!safeMember(name))
        throw new Error("Archive contains an unsafe path");
    return { name, size: dir ? 0 : size, modified: number(bytes, at + 136, 12) * 1000, dir, offset: at + BLOCK };
}
/** The members of a tar archive, in order. Long names from GNU and pax headers are honoured. */
export function readTar(bytes) {
    const members = [];
    let pending = { longName: null, pax: {} };
    for (let at = 0; at + BLOCK <= bytes.length && !isZeroBlock(bytes, at);) {
        const size = number(bytes, at + 124, 12);
        const type = String.fromCharCode(bytes[at + 156]);
        const body = at + BLOCK;
        if (body + size > bytes.length)
            throw new Error("Archive is cut short");
        if (type === "L")
            pending.longName = field(bytes, body, size);
        else if (type === "x")
            pending.pax = pax(bytes.subarray(body, body + size));
        else if (type !== "g") {
            const member = entry(bytes, at, type, size, pending);
            if (member)
                members.push(member);
            if (members.length > MAX_ENTRIES)
                throw new Error("Archive has more than 20,000 entries");
            pending = { longName: null, pax: {} };
        }
        at = body + Math.ceil(size / BLOCK) * BLOCK;
    }
    return members;
}
/** A member's bytes, refused past the 16 MB a preview opens. */
export function tarMember(bytes, members, name) {
    const member = members.find((m) => m.name === name && !m.dir);
    if (!member)
        throw new Error("Archive member is missing");
    if (member.size > MAX_MEMBER_BYTES)
        throw new Error("Archive member exceeds 16 MB");
    return new Blob([bytes.slice(member.offset, member.offset + member.size)]);
}
const isGzip = (bytes) => bytes[0] === 0x1f && bytes[1] === 0x8b;
/** The name a gzip header carries (FNAME), if any. */
export function gzipName(bytes) {
    if (!isGzip(bytes) || !(bytes[3] & 0x08))
        return null;
    let at = 10;
    if (bytes[3] & 0x04)
        at += 2 + (bytes[10] | (bytes[11] << 8));
    const end = bytes.indexOf(0, at);
    return end > at ? new TextDecoder("latin1").decode(bytes.subarray(at, end)) : null;
}
/** Opens gzip with the browser's DecompressionStream, refusing anything past 256 MB. */
async function gunzip(bytes, limit = MAX_EXPANDED) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    const reader = stream.getReader();
    const parts = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done)
            break;
        size += value.length;
        if (size > limit) {
            await reader.cancel();
            throw new Error("Expanded archive exceeds 256 MB");
        }
        parts.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
        out.set(part, at);
        at += part.length;
    }
    return out;
}
/**
 * Opens a .tar, .tar.gz, .tgz or lone .gz. A .gz that holds no tar is one
 * member, named by its header or by the file's name without `.gz`.
 */
export async function openTar(bytes, fileName) {
    if (!isGzip(bytes))
        return { bytes, members: readTar(bytes) };
    const inner = await gunzip(bytes);
    if (isTar(inner))
        return { bytes: inner, members: readTar(inner) };
    const name = gzipName(bytes) ?? (fileName.replace(/\.gz$/i, "").split("/").pop() || "file");
    return { bytes: inner, members: [{ name, size: inner.length, modified: 0, dir: false, offset: 0 }] };
}
//# sourceMappingURL=preview-tar.js.map