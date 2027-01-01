import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { columnsOf, isSqlite, readSqlite, varint } from "./preview-sqlite.js";
import { gzipName, isTar, openTar, readTar, tarMember } from "./preview-tar.js";

const fixture = (name: string) => new Uint8Array(readFileSync(`test/fixtures/${name}`));
const LONG = "set/" + "very-long-folder-name-".repeat(6) + "/chords.md";

describe("tar", () => {
  it("lists a tar's members with pax long names", () => {
    const bytes = fixture("songs.tar");
    expect(isTar(bytes)).toBe(true);
    const members = readTar(bytes);
    expect(members.map((m) => [m.name, m.dir, m.size])).toEqual([
      ["set/", true, 0],
      ["set/lyrics.txt", false, 17],
      [LONG, false, 15],
    ]);
    expect(members[1]!.modified).toBe(1767225600000);
  });

  it("opens a tar.gz and reads a member", async () => {
    const { bytes, members } = await openTar(fixture("songs.tar.gz"), "songs.tar.gz");
    expect(members).toHaveLength(3);
    expect(await tarMember(bytes, members, "set/lyrics.txt").text()).toBe("Verse one\nChorus\n");
    expect(() => tarMember(bytes, members, "set/")).toThrow("missing");
  });

  it("opens a lone .gz as one member named from the file", async () => {
    const { bytes, members } = await openTar(fixture("notes.txt.gz"), "folder/notes.txt.gz");
    expect(gzipName(fixture("notes.txt.gz"))).toBeNull();
    expect(members.map((m) => m.name)).toEqual(["notes.txt"]);
    expect(await tarMember(bytes, members, "notes.txt").text()).toBe("Just one file\n");
  });

  it("refuses a cut-short archive and an unsafe path", () => {
    expect(() => readTar(fixture("songs.tar").slice(0, 1030))).toThrow();
    const bytes = fixture("songs.tar").slice();
    const evil = new TextEncoder().encode("../escape.txt\0");
    // The second header holds set/lyrics.txt: overwrite its name and fix nothing else.
    const at = readTar(bytes)[1]!.offset - 512;
    bytes.set(evil, at);
    expect(() => readTar(bytes)).toThrow("unsafe");
  });
});

describe("sqlite", () => {
  it("reads varints of one and nine bytes", () => {
    expect(varint(Uint8Array.of(0x05), 0)).toEqual([5, 1]);
    expect(varint(Uint8Array.of(0x81, 0x00), 0)).toEqual([128, 2]);
    expect(varint(new Uint8Array(9).fill(0x80).fill(0x01, 8), 0)[1]).toBe(9);
  });

  it("reads column names and the rowid's alias from CREATE TABLE", () => {
    expect(columnsOf('CREATE TABLE "set list" (id INTEGER PRIMARY KEY, title TEXT NOT NULL, "key" TEXT, CHECK (id > 0))')).toEqual({
      columns: ["id", "title", "key"],
      rowidAlias: 0,
      withoutRowid: false,
    });
    expect(columnsOf("CREATE TABLE t (a TEXT, b TEXT, PRIMARY KEY (a, b)) WITHOUT ROWID").withoutRowid).toBe(true);
    expect(columnsOf("CREATE TABLE t ([odd, name] INT, `b` DECIMAL(10, 2))").columns).toEqual(["odd, name", "b"]);
  });

  it("lists the tables with their first rows and a full count", () => {
    const bytes = fixture("setlist.sqlite");
    expect(isSqlite(bytes)).toBe(true);
    const [setList, pairs] = readSqlite(bytes, 50);
    expect(setList!.name).toBe("set list");
    expect(setList!.columns).toEqual(["id", "title", "key", "bpm", "length", "art", "notes"]);
    expect(setList!.count).toBe(500);
    expect(setList!.rows).toHaveLength(50);
    const [first, second] = setList!.rows;
    expect(first!.slice(0, 6)).toEqual(["1", "Song 1", "D", "-5", String(1 / 7), "BLOB, 3 bytes"]);
    // A note long enough to spill onto overflow pages is read whole, then cut for its cell.
    expect(first![6]).toBe(`${"Long note. ".repeat(200).slice(0, 300)}\u2026`);
    expect(second![3]).toBe(String(2 ** 40 + 3));
    expect(setList!.rows[49]![0]).toBe("50");
    // With no cut, the note that spilled onto overflow pages comes back whole.
    expect(readSqlite(bytes, 1, Infinity)[0]!.rows[0]![6]).toBe("Long note. ".repeat(200));
    expect(pairs).toMatchObject({ name: "pairs", note: expect.stringContaining("WITHOUT ROWID") });
  });

  it("refuses a file that isn't a database", () => {
    expect(() => readSqlite(new Uint8Array(200))).toThrow("Not a SQLite database");
  });
});
