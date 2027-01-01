import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { fitTo, decryptOffice, spinPassword } from "./preview-office-crypt.js";
import { isCompoundFile, isEncryptedOffice, isEncryptedPdf, PasswordError, readCompoundStreams } from "./preview-lock.js";
import { sha512 } from "@noble/hashes/sha2.js";

const fixture = (name: string) => new Uint8Array(readFileSync(`test/fixtures/${name}`));

describe("locked files", () => {
  it("tells a locked Office file from a plain one", () => {
    expect(isCompoundFile(fixture("locked.docx"))).toBe(true);
    expect(isEncryptedOffice(fixture("locked.docx"))).toBe(true);
    expect(isEncryptedOffice(fixture("plain.docx"))).toBe(false);
    expect(isEncryptedOffice(new Uint8Array(600))).toBe(false);
  });

  it("reads the encryption streams out of the compound file", () => {
    const streams = readCompoundStreams(fixture("locked.docx"), ["EncryptionInfo", "EncryptedPackage", "Nope"]);
    expect([...streams.keys()].sort()).toEqual(["EncryptedPackage", "EncryptionInfo"]);
    expect(streams.get("EncryptionInfo")![0]).toBe(4);
  });

  it("refuses a compound file whose sectors run off the end", () => {
    const bytes = fixture("locked.docx").slice(0, 1024);
    expect(() => readCompoundStreams(bytes, ["EncryptionInfo"])).toThrow();
    expect(isEncryptedOffice(bytes)).toBe(false);
  });

  it("opens an agile-encrypted file with its password", async () => {
    const zip = await JSZip.loadAsync(decryptOffice(fixture("locked.docx"), "chapel"));
    expect(await zip.file("word/document.xml")!.async("string")).toContain("Stage plot, locked");
  });

  it("says a wrong password is wrong", () => {
    let caught: unknown;
    try {
      decryptOffice(fixture("locked.docx"), "chapel2");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(PasswordError);
    expect((caught as PasswordError).incorrect).toBe(true);
  });

  it("tells an encrypted PDF from a plain one", () => {
    expect(isEncryptedPdf(fixture("locked.pdf"))).toBe(true);
    expect(isEncryptedPdf(fixture("plain.pdf"))).toBe(false);
    expect(isEncryptedPdf(new TextEncoder().encode("%PDF-1.7\n<< /EncryptMetadata false >>"))).toBe(false);
    expect(isEncryptedPdf(new TextEncoder().encode("not a pdf /Encrypt 5 0 R"))).toBe(false);
  });

  it("sizes keys and IVs by cutting or padding with 0x36", () => {
    expect([...fitTo(Uint8Array.of(1, 2, 3), 5)]).toEqual([1, 2, 3, 0x36, 0x36]);
    expect([...fitTo(Uint8Array.of(1, 2, 3), 2)]).toEqual([1, 2]);
  });

  it("spins the password hash round by round", () => {
    const salt = Uint8Array.of(1, 2, 3, 4);
    const zero = spinPassword(sha512, salt, "a", 0);
    const one = spinPassword(sha512, salt, "a", 1);
    expect([...one]).toEqual([...sha512(Uint8Array.of(0, 0, 0, 0, ...zero))]);
  });
});

describe("the engine and a locked file", () => {
  it("asks for a password, says a wrong one is wrong, and opens on the right one with no second fetch", async () => {
    const bytes = fixture("locked.docx");
    let fetches = 0;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      fetches++;
      return new Response(bytes.slice());
    }) as typeof fetch;
    try {
      const { createPreviewEngine } = await import("./preview-engine.js");
      const sent: Array<{ type: string; incorrect?: boolean; value?: unknown }> = [];
      const run = createPreviewEngine((message) => sent.push(message as (typeof sent)[number]), new AbortController().signal);
      await run({ op: "docx", url: "https://files.test/locked.docx", name: "locked.docx" });
      expect(sent.at(-1)).toEqual({ type: "password", incorrect: false });
      await run({ op: "unlock", password: "wrong" });
      expect(sent.at(-1)).toEqual({ type: "password", incorrect: true });
      await run({ op: "unlock", password: "chapel" });
      expect(sent.at(-1)?.type).toBe("result");
      expect(sent.at(-1)?.value).toBeInstanceOf(Blob);
      expect(fetches).toBe(1);
      // A stray unlock after the file opened does nothing.
      const count = sent.length;
      await run({ op: "unlock", password: "chapel" });
      expect(sent.length).toBe(count);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
