/**
 * Telling a locked file from a broken one (0.36). An encrypted Word, Excel
 * or PowerPoint file is not a zip at all: Office wraps the real package in
 * an OLE compound file with an `EncryptionInfo` stream beside it. An
 * encrypted PDF names an `/Encrypt` dictionary in its trailer.
 */

/** A locked file that needs a password, or whose password was wrong. */
export class PasswordError extends Error {
  constructor(readonly incorrect: boolean) {
    super(incorrect ? "Incorrect password" : "Password required");
    this.name = "PasswordError";
  }
}

const CFB_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const END_OF_CHAIN = 0xfffffffe;
const FREE = 0xffffffff;

/** Whether the bytes are an OLE compound file, as a locked Office file or an old .doc is. */
export function isCompoundFile(bytes: Uint8Array): boolean {
  return bytes.length >= 512 && CFB_MAGIC.every((b, i) => bytes[i] === b);
}

type Compound = {
  bytes: Uint8Array;
  u32: (at: number) => number;
  sectorSize: number;
  sectorCount: number;
  sector: (n: number) => Uint8Array;
};

function compound(bytes: Uint8Array): Compound {
  if (!isCompoundFile(bytes)) throw new Error("Not a compound file");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sectorSize = 1 << view.getUint16(0x1e, true);
  if (sectorSize !== 512 && sectorSize !== 4096) throw new Error("Unknown compound file sector size");
  const sectorCount = Math.floor(bytes.length / sectorSize);
  const sector = (n: number) => {
    if (n >= sectorCount) throw new Error("Compound file sector out of range");
    const at = (n + 1) * sectorSize;
    return bytes.subarray(at, at + sectorSize);
  };
  return { bytes, u32: (at) => view.getUint32(at, true), sectorSize, sectorCount, sector };
}

const words = (block: Uint8Array) => {
  const view = new DataView(block.buffer, block.byteOffset, block.byteLength);
  return Array.from({ length: block.byteLength >> 2 }, (_, i) => view.getUint32(i * 4, true));
};

/** The FAT: 109 of its sectors are named in the header, the rest in the DIFAT chain. */
function fatTable({ u32, sector, sectorCount }: Compound): Uint32Array {
  const fatSectors: number[] = [];
  const fatCount = u32(0x2c);
  for (let i = 0; i < 109 && fatSectors.length < fatCount; i++) fatSectors.push(u32(0x4c + i * 4));
  for (let difat = u32(0x44), hops = 0; fatSectors.length < fatCount && difat !== END_OF_CHAIN && difat !== FREE; hops++) {
    if (hops > sectorCount) throw new Error("Compound file DIFAT loops");
    const list = words(sector(difat));
    const next = list.pop()!;
    fatSectors.push(...list.slice(0, fatCount - fatSectors.length));
    difat = next;
  }
  return Uint32Array.from(fatSectors.flatMap((n) => words(sector(n))));
}

function chain(start: number, table: Uint32Array, limit: number): number[] {
  const out: number[] = [];
  for (let n = start; n !== END_OF_CHAIN && n !== FREE; n = table[n] ?? END_OF_CHAIN) {
    if (out.length > limit || n >= table.length) throw new Error("Compound file chain is broken");
    out.push(n);
  }
  return out;
}

function gather(links: number[], size: number, unit: number, block: (n: number) => Uint8Array): Uint8Array {
  const out = new Uint8Array(size);
  links.slice(0, Math.ceil(size / unit)).forEach((n, i) => out.set(block(n).subarray(0, Math.min(unit, size - i * unit)), i * unit));
  return out;
}

type Entry = { name: string; type: number; start: number; size: number };

function directory(dir: Uint8Array): Entry[] {
  const view = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const entries: Entry[] = [];
  for (let at = 0; at + 128 <= dir.length; at += 128) {
    const length = Math.min(64, view.getUint16(at + 0x40, true));
    let name = "";
    for (let i = 0; i + 2 < length; i += 2) name += String.fromCharCode(view.getUint16(at + i, true));
    entries.push({ name, type: dir[at + 0x42]!, start: view.getUint32(at + 0x74, true), size: view.getUint32(at + 0x78, true) });
  }
  return entries;
}

/**
 * Reads named streams from the top of a compound file. Streams it can't
 * find are left out. Throws on a file whose sector chains run off the end
 * or loop.
 */
export function readCompoundStreams(bytes: Uint8Array, names: readonly string[]): Map<string, Uint8Array> {
  const file = compound(bytes);
  const { u32, sectorSize, sectorCount, sector } = file;
  const fat = fatTable(file);
  const readChain = (start: number, size: number) => gather(chain(start, fat, sectorCount), size, sectorSize, sector);

  const dirLinks = chain(u32(0x30), fat, sectorCount);
  const entries = directory(gather(dirLinks, dirLinks.length * sectorSize, sectorSize, sector));
  const root = entries[0];
  if (!root || root.type !== 5) throw new Error("Compound file has no root");

  // Streams under the cutoff (4,096 bytes) live in the root's mini stream.
  const miniSize = 1 << (bytes[0x20]! | (bytes[0x21]! << 8));
  let mini: { stream: Uint8Array; table: Uint32Array } | null = null;
  const miniStream = () =>
    (mini ??= { stream: readChain(root.start, root.size), table: Uint32Array.from(words(readChain(u32(0x3c), u32(0x40) * sectorSize))) });

  const found = new Map<string, Uint8Array>();
  for (const entry of entries) {
    if (entry.type !== 2 || !names.includes(entry.name) || found.has(entry.name)) continue;
    if (entry.size > bytes.length) throw new Error("Compound file stream is larger than the file");
    if (entry.size >= u32(0x38)) {
      found.set(entry.name, readChain(entry.start, entry.size));
      continue;
    }
    const { stream, table } = miniStream();
    const links = chain(entry.start, table, stream.length / miniSize);
    found.set(entry.name, gather(links, entry.size, miniSize, (n) => stream.subarray(n * miniSize, (n + 1) * miniSize)));
  }
  return found;
}

/** Whether a compound file holds an encrypted Office package. */
export function isEncryptedOffice(bytes: Uint8Array): boolean {
  if (!isCompoundFile(bytes)) return false;
  try {
    const streams = readCompoundStreams(bytes, ["EncryptionInfo", "EncryptedPackage"]);
    return streams.has("EncryptionInfo") && streams.has("EncryptedPackage");
  } catch {
    return false;
  }
}

/**
 * Whether a PDF is encrypted: its trailer, or the cross-reference stream
 * that stands in for one, names an `/Encrypt` dictionary. Reads the first
 * and last 64 KB, where a trailer sits, linearized or not.
 */
export function isEncryptedPdf(bytes: Uint8Array): boolean {
  const span = 64 * 1024;
  const text = (from: number, to: number) => {
    let out = "";
    for (let i = from; i < to; i++) out += String.fromCharCode(bytes[i]!);
    return out;
  };
  const head = text(0, Math.min(bytes.length, span));
  if (!head.startsWith("%PDF-")) return false;
  const tail = bytes.length > span ? text(Math.max(span, bytes.length - span), bytes.length) : "";
  return /\/Encrypt(?![A-Za-z])/.test(head) || /\/Encrypt(?![A-Za-z])/.test(tail);
}
