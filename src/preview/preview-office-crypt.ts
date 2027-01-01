/**
 * Opening a password-locked Word, Excel or PowerPoint file (0.36), after
 * MS-OFFCRYPTO: agile encryption, which Office has written since 2010, and
 * standard encryption from Office 2007. It loads only when a locked file
 * opens, and runs in the preview's worker.
 */
import { cbc, ecb } from "@noble/ciphers/aes.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { PasswordError, readCompoundStreams } from "./preview-lock.js";

type Hash = ((message: Uint8Array) => Uint8Array) & { outputLen: number };
const HASHES: Record<string, Hash> = { SHA1: sha1, SHA256: sha256, SHA384: sha384, SHA512: sha512 };
const NO_PADDING = { disablePadding: true };
const SEGMENT = 4096;
/** The block keys MS-OFFCRYPTO fixes for the verifier's input, its hash, and the package key. */
const VERIFIER_INPUT = Uint8Array.of(0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79);
const VERIFIER_VALUE = Uint8Array.of(0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e);
const KEY_VALUE = Uint8Array.of(0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6);

/** This file's encryption is one the preview can't open. */
class UnsupportedEncryption extends Error {
  constructor() {
    super("This file's encryption isn't supported");
  }
}

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const u32le = (n: number) => {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n, true);
  return out;
};
const utf16le = (text: string) => {
  const out = new Uint8Array(text.length * 2);
  const view = new DataView(out.buffer);
  for (let i = 0; i < text.length; i++) view.setUint16(i * 2, text.charCodeAt(i), true);
  return out;
};
const base64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
/** Cut to `length`, or pad with 0x36 to it, as MS-OFFCRYPTO sizes a key or an IV. */
export const fitTo = (bytes: Uint8Array, length: number) => {
  const out = new Uint8Array(length).fill(0x36);
  out.set(bytes.subarray(0, length));
  return out;
};
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/** The password's hash after `spins` rounds: H(salt + password), then H(i + H) for each round. */
export function spinPassword(hash: Hash, salt: Uint8Array, password: string, spins: number): Uint8Array {
  const block = new Uint8Array(4 + hash.outputLen);
  const counter = new DataView(block.buffer);
  block.set(hash(concat(salt, utf16le(password))), 4);
  for (let i = 0; i < spins; i++) {
    counter.setUint32(0, i, true);
    block.set(hash(block), 4);
  }
  return block.slice(4);
}

function packageSize(data: Uint8Array): number {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getUint32(0, true) + view.getUint32(4, true) * 2 ** 32;
}

function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, key, value] of tag.matchAll(/([A-Za-z]+)="([^"]*)"/g)) out[key!] = value!;
  return out;
}

type Params = Record<string, string>;

function agileParams(info: Uint8Array): { keyData: Params; encryptor: Params } {
  const xml = new TextDecoder().decode(info.subarray(8));
  const keyData = attributes(/<(?:\w+:)?keyData\b([^>]*)>/.exec(xml)?.[1] ?? "");
  const encryptor = [...xml.matchAll(/<(?:\w+:)?encryptedKey\b([^>]*)>/g)].map((m) => attributes(m[1]!)).find((a) => a.spinCount);
  if (!encryptor || !keyData.saltValue) throw new UnsupportedEncryption();
  const readable = (part: Params) => part.cipherAlgorithm === "AES" && part.cipherChaining === "ChainingModeCBC" && Boolean(HASHES[part.hashAlgorithm!]);
  if (!readable(keyData) || !readable(encryptor)) throw new UnsupportedEncryption();
  return { keyData, encryptor };
}

/** The package key, once the password has opened the verifier. */
function agileSecret(keyData: Params, encryptor: Params, password: string): Uint8Array {
  const hash = HASHES[encryptor.hashAlgorithm!]!;
  const salt = base64(encryptor.saltValue!);
  const keyBytes = Number(encryptor.keyBits) / 8;
  const spun = spinPassword(hash, salt, password, Number(encryptor.spinCount));
  const open = (blockKey: Uint8Array, field: string) =>
    cbc(fitTo(hash(concat(spun, blockKey)), keyBytes), fitTo(salt, Number(encryptor.blockSize)), NO_PADDING).decrypt(base64(encryptor[field]!));
  const input = open(VERIFIER_INPUT, "encryptedVerifierHashInput").subarray(0, Number(encryptor.saltSize));
  const expected = open(VERIFIER_VALUE, "encryptedVerifierHashValue").subarray(0, hash.outputLen);
  if (!same(hash(input), expected)) throw new PasswordError(true);
  return open(KEY_VALUE, "encryptedKeyValue").subarray(0, Number(keyData.keyBits) / 8);
}

function agile(info: Uint8Array, data: Uint8Array, password: string): Uint8Array {
  const { keyData, encryptor } = agileParams(info);
  const secret = agileSecret(keyData, encryptor, password);
  const dataHash = HASHES[keyData.hashAlgorithm!]!;
  const dataSalt = base64(keyData.saltValue!);
  const blockSize = Number(keyData.blockSize);
  const body = data.subarray(8);
  const out = new Uint8Array(Math.ceil(body.length / 16) * 16);
  // The package is cut into 4,096-byte segments, each with an IV of its own.
  for (let i = 0, at = 0; at < body.length; i++, at += SEGMENT) {
    const segment = body.subarray(at, at + SEGMENT);
    if (segment.length % 16) throw new Error("Encrypted package is cut short");
    const iv = fitTo(dataHash(concat(dataSalt, u32le(i))), blockSize);
    out.set(cbc(secret, iv, NO_PADDING).decrypt(segment), at);
  }
  return out.subarray(0, packageSize(data));
}

function standard(info: Uint8Array, data: Uint8Array, password: string): Uint8Array {
  const view = new DataView(info.buffer, info.byteOffset, info.byteLength);
  const headerSize = view.getUint32(8, true);
  const algorithm = view.getUint32(12 + 8, true);
  const keyBits = view.getUint32(12 + 16, true);
  // AES-128, -192 or -256 under SHA-1. RC4 files are older than the format.
  if (![0x660e, 0x660f, 0x6610].includes(algorithm) || ![128, 192, 256].includes(keyBits)) throw new UnsupportedEncryption();
  const at = 12 + headerSize;
  const saltSize = view.getUint32(at, true);
  const salt = info.slice(at + 4, at + 4 + saltSize);
  const verifier = info.slice(at + 4 + saltSize, at + 20 + saltSize);
  const verifierHash = info.slice(at + 24 + saltSize, at + 56 + saltSize);

  const final = sha1(concat(spinPassword(sha1, salt, password, 50_000), u32le(0)));
  const derive = (fill: number) => {
    const buffer = new Uint8Array(64).fill(fill);
    final.forEach((b, i) => (buffer[i]! ^= b));
    return sha1(buffer);
  };
  const key = concat(derive(0x36), derive(0x5c)).subarray(0, keyBits / 8);
  const aes = () => ecb(key, NO_PADDING);
  if (!same(sha1(aes().decrypt(verifier)), aes().decrypt(verifierHash).subarray(0, 20))) throw new PasswordError(true);
  const body = data.subarray(8);
  return aes().decrypt(body.subarray(0, body.length - (body.length % 16))).subarray(0, packageSize(data));
}

/**
 * The zip inside a locked Office file, opened with `password`. Throws
 * `PasswordError(true)` for a wrong password and `UnsupportedEncryption`
 * for a scheme it can't read.
 */
export function decryptOffice(bytes: Uint8Array, password: string): Uint8Array {
  const streams = readCompoundStreams(bytes, ["EncryptionInfo", "EncryptedPackage"]);
  const info = streams.get("EncryptionInfo");
  const data = streams.get("EncryptedPackage");
  if (!info || !data || info.length < 12 || data.length < 8) throw new UnsupportedEncryption();
  const view = new DataView(info.buffer, info.byteOffset, info.byteLength);
  const major = view.getUint16(0, true);
  const minor = view.getUint16(2, true);
  const flags = view.getUint32(4, true);
  if (major === 4 && minor === 4) return agile(info, data, password);
  if ([2, 3, 4].includes(major) && minor === 2 && (flags & 0x24) === 0x24) return standard(info, data, password);
  throw new UnsupportedEncryption();
}
