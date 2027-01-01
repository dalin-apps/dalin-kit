/**
 * Tar archives, tar.gz and a lone .gz (0.37), from T3 Code's archive
 * preview: read in the worker with the browser's own gzip, so no library
 * comes with them.
 */
import { type ArchiveEntry } from "./preview-data.js";
export type TarMember = ArchiveEntry & {
    offset: number;
};
/** Whether the bytes start with a tar header: "ustar" at 257, or a checksum that adds up. */
export declare function isTar(bytes: Uint8Array): boolean;
/** The members of a tar archive, in order. Long names from GNU and pax headers are honoured. */
export declare function readTar(bytes: Uint8Array): TarMember[];
/** A member's bytes, refused past the 16 MB a preview opens. */
export declare function tarMember(bytes: Uint8Array, members: readonly TarMember[], name: string): Blob;
/** The name a gzip header carries (FNAME), if any. */
export declare function gzipName(bytes: Uint8Array): string | null;
/**
 * Opens a .tar, .tar.gz, .tgz or lone .gz. A .gz that holds no tar is one
 * member, named by its header or by the file's name without `.gz`.
 */
export declare function openTar(bytes: Uint8Array, fileName: string): Promise<{
    bytes: Uint8Array;
    members: TarMember[];
}>;
//# sourceMappingURL=preview-tar.d.ts.map