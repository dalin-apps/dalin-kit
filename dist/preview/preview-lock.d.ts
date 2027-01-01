/**
 * Telling a locked file from a broken one (0.36). An encrypted Word, Excel
 * or PowerPoint file is not a zip at all: Office wraps the real package in
 * an OLE compound file with an `EncryptionInfo` stream beside it. An
 * encrypted PDF names an `/Encrypt` dictionary in its trailer.
 */
/** A locked file that needs a password, or whose password was wrong. */
export declare class PasswordError extends Error {
    readonly incorrect: boolean;
    constructor(incorrect: boolean);
}
/** Whether the bytes are an OLE compound file, as a locked Office file or an old .doc is. */
export declare function isCompoundFile(bytes: Uint8Array): boolean;
/**
 * Reads named streams from the top of a compound file. Streams it can't
 * find are left out. Throws on a file whose sector chains run off the end
 * or loop.
 */
export declare function readCompoundStreams(bytes: Uint8Array, names: readonly string[]): Map<string, Uint8Array>;
/** Whether a compound file holds an encrypted Office package. */
export declare function isEncryptedOffice(bytes: Uint8Array): boolean;
/**
 * Whether a PDF is encrypted: its trailer, or the cross-reference stream
 * that stands in for one, names an `/Encrypt` dictionary. Reads the first
 * and last 64 KB, where a trailer sits, linearized or not.
 */
export declare function isEncryptedPdf(bytes: Uint8Array): boolean;
//# sourceMappingURL=preview-lock.d.ts.map