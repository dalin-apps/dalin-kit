type Hash = ((message: Uint8Array) => Uint8Array) & {
    outputLen: number;
};
/** Cut to `length`, or pad with 0x36 to it, as MS-OFFCRYPTO sizes a key or an IV. */
export declare const fitTo: (bytes: Uint8Array, length: number) => Uint8Array<ArrayBuffer>;
/** The password's hash after `spins` rounds: H(salt + password), then H(i + H) for each round. */
export declare function spinPassword(hash: Hash, salt: Uint8Array, password: string, spins: number): Uint8Array;
/**
 * The zip inside a locked Office file, opened with `password`. Throws
 * `PasswordError(true)` for a wrong password and `UnsupportedEncryption`
 * for a scheme it can't read.
 */
export declare function decryptOffice(bytes: Uint8Array, password: string): Uint8Array;
export {};
//# sourceMappingURL=preview-office-crypt.d.ts.map