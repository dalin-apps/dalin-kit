/**
 * A read-only look inside a SQLite database (0.37): its tables, their
 * columns and their first rows. T3 Code loads sql.js and its 650 KB of
 * WebAssembly for this. A preview only reads, so the kit walks the file's
 * b-trees itself, after the file format at sqlite.org/fileformat.html.
 */

export type SqliteTable = {
  name: string;
  columns: string[];
  rows: string[][];
  /** Every row in the table, past the ones read. */
  count: number;
  /** Set when the table can't be read here: a WITHOUT ROWID table, or a broken page. */
  note?: string;
};

const MAGIC = "SQLite format 3\0";
const LEAF_TABLE = 13;
const INTERIOR_TABLE = 5;

type Db = { bytes: Uint8Array; view: DataView; pageSize: number; usable: number; text: TextDecoder };

export function isSqlite(bytes: Uint8Array): boolean {
  return bytes.length >= 100 && MAGIC.split("").every((c, i) => bytes[i] === c.charCodeAt(0));
}

function open(bytes: Uint8Array): Db {
  if (!isSqlite(bytes)) throw new Error("Not a SQLite database");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const raw = view.getUint16(16);
  const pageSize = raw === 1 ? 65536 : raw;
  if (pageSize < 512 || pageSize & (pageSize - 1)) throw new Error("Database has a bad page size");
  const encoding = view.getUint32(56);
  const text = new TextDecoder(encoding === 2 ? "utf-16le" : encoding === 3 ? "utf-16be" : "utf-8");
  return { bytes, view, pageSize, usable: pageSize - bytes[20]!, text };
}

/** A varint: big-endian seven bits a byte, the ninth byte whole. */
export function varint(bytes: Uint8Array, at: number): [value: number, length: number] {
  let value = 0;
  for (let i = 0; i < 8; i++) {
    const b = bytes[at + i]!;
    value = value * 128 + (b & 0x7f);
    if (!(b & 0x80)) return [value, i + 1];
  }
  return [value * 256 + bytes[at + 8]!, 9];
}

const pageStart = (db: Db, page: number) => {
  const start = (page - 1) * db.pageSize;
  if (page < 1 || start >= db.bytes.length) throw new Error("Database page out of range");
  return start;
};

/** A leaf cell's payload, following its overflow pages when it spills. */
function payload(db: Db, at: number, size: number): Uint8Array {
  const u = db.usable;
  const maxLocal = u - 35;
  if (size <= maxLocal) return db.bytes.subarray(at, at + size);
  const minLocal = Math.floor(((u - 12) * 32) / 255) - 23;
  const k = minLocal + ((size - minLocal) % (u - 4));
  const local = k <= maxLocal ? k : minLocal;
  const out = new Uint8Array(size);
  out.set(db.bytes.subarray(at, at + local));
  let filled = local;
  let next = db.view.getUint32(at + local);
  for (let hops = 0; next && filled < size; hops++) {
    if (hops > db.bytes.length / db.pageSize) throw new Error("Database overflow chain loops");
    const start = pageStart(db, next);
    const take = Math.min(u - 4, size - filled);
    out.set(db.bytes.subarray(start + 4, start + 4 + take), filled);
    filled += take;
    next = db.view.getUint32(start);
  }
  return out;
}

type Value = null | number | bigint | string | Uint8Array;

/** A record: a header of serial types, then the values they describe. */
function record(bytes: Uint8Array, text: TextDecoder): Value[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const [headerSize, first] = varint(bytes, 0);
  const types: number[] = [];
  for (let at = first; at < headerSize; ) {
    const [type, length] = varint(bytes, at);
    types.push(type);
    at += length;
  }
  let at = headerSize;
  /** A big-endian two's-complement integer of 1 to 6 bytes. */
  const int = (length: number) => {
    let n = 0;
    for (let i = 0; i < length; i++) n = n * 256 + bytes[at + i]!;
    return n >= 2 ** (length * 8 - 1) ? n - 2 ** (length * 8) : n;
  };
  return types.map((type): Value => {
    const [value, length] = decodeValue(type, bytes, view, at, text, int);
    at += length;
    return value;
  });
}

const INT_SIZES = [0, 1, 2, 3, 4, 6];

/** One value by its serial type: null, an integer, a float, the constants 0 and 1, a blob or text. */
function decodeValue(type: number, bytes: Uint8Array, view: DataView, at: number, text: TextDecoder, int: (length: number) => number): [Value, number] {
  if (type === 0) return [null, 0];
  if (type === 8 || type === 9) return [type - 8, 0];
  if (type < 6) return [int(INT_SIZES[type]!), INT_SIZES[type]!];
  if (type === 6) return [view.getBigInt64(at), 8];
  if (type === 7) return [view.getFloat64(at), 8];
  if (type < 12) throw new Error("Database record has a reserved type");
  const length = Math.floor((type - 12) / 2);
  const body = bytes.subarray(at, at + length);
  return [type % 2 === 0 ? body : text.decode(body), length];
}

type Row = (rowid: number, values: () => Value[]) => boolean | void;

/** A page's kind, cell count and where its cell pointers start. */
function pageHeader(db: Db, page: number) {
  const start = pageStart(db, page);
  const header = page === 1 ? start + 100 : start;
  const type = db.bytes[header];
  return { start, header, type, cells: db.view.getUint16(header + 3), pointers: header + (type === LEAF_TABLE ? 8 : 12) };
}

/** Reads a leaf page's rows. False once `row` asks to stop. */
function leafRows(db: Db, { start, cells, pointers }: ReturnType<typeof pageHeader>, row: Row): boolean {
  for (let i = 0; i < cells; i++) {
    let at = start + db.view.getUint16(pointers + i * 2);
    const [size, a] = varint(db.bytes, at);
    const [rowid, b] = varint(db.bytes, at + a);
    at += a + b;
    if (row(rowid, () => record(payload(db, at, size), db.text)) === false) return false;
  }
  return true;
}

/** Walks a table b-tree from its root, calling `row` for each leaf cell until it returns false. */
function walk(db: Db, root: number, row: Row): void {
  const stack = [root];
  const seen = new Set<number>();
  while (stack.length) {
    const page = stack.pop()!;
    if (seen.has(page)) throw new Error("Database b-tree loops");
    seen.add(page);
    const head = pageHeader(db, page);
    if (head.type === LEAF_TABLE) {
      if (!leafRows(db, head, row)) return;
      continue;
    }
    if (head.type !== INTERIOR_TABLE) throw new Error("Not a table b-tree");
    // Children go on the stack right to left, so the leftmost is read first.
    stack.push(db.view.getUint32(head.header + 8));
    for (let i = head.cells - 1; i >= 0; i--) stack.push(db.view.getUint32(head.start + db.view.getUint16(head.pointers + i * 2)));
  }
}

/** The body of CREATE TABLE cut at its top-level commas, past quotes, brackets and parentheses. */
function definitions(body: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const [token] of body.matchAll(/"(?:[^"]|"")*"|'(?:[^']|'')*'|`[^`]*`|\[[^\]]*\]|[(),]|[^"'`[(),]+/g)) {
    depth += token === "(" ? 1 : token === ")" ? -1 : 0;
    if (token === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += token;
  }
  return parts.map((p) => p.trim());
}

const NAME = /^(?:"((?:[^"]|"")*)"|`([^`]*)`|\[([^\]]*)\]|'([^']*)'|(\S+))/;

/** Column names from a CREATE TABLE statement, and which one is the rowid's alias. */
export function columnsOf(sql: string): { columns: string[]; rowidAlias: number; withoutRowid: boolean } {
  const open = sql.indexOf("(");
  const close = sql.lastIndexOf(")");
  const withoutRowid = /\)\s*WITHOUT\s+ROWID/i.test(sql.slice(close - 1));
  const columns: string[] = [];
  let rowidAlias = -1;
  const parts = open < 0 || close < open ? [] : definitions(sql.slice(open + 1, close));
  for (const part of parts.filter((p) => !/^(CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN)\b/i.test(p))) {
    const name = NAME.exec(part);
    if (!name) continue;
    // INTEGER PRIMARY KEY (not DESC) makes the column the rowid, stored as NULL in the record.
    if (/^\S+\s+INTEGER\s+PRIMARY\s+KEY\b(?!\s+DESC)/i.test(part.replace(NAME, "x"))) rowidAlias = columns.length;
    columns.push(name.slice(1).find((v) => v !== undefined)!.replace(/""/g, '"'));
  }
  return { columns, rowidAlias, withoutRowid };
}

/** The longest text a cell shows by default: past it the words are cut, so one long note can't make a row a page tall. */
const CELL_TEXT = 300;

function show(value: Value, cut: number): string {
  if (value === null) return "NULL";
  if (value instanceof Uint8Array) return `BLOB, ${value.length} bytes`;
  const text = String(value);
  return text.length > cut ? `${text.slice(0, cut)}\u2026` : text;
}

/** Reads one table's rows into `table`, up to `limit`, counting them all. */
function readTable(db: Db, root: number, table: SqliteTable, rowidAlias: number, limit: number, cut: number): void {
  walk(db, root, (rowid, read) => {
    table.count++;
    if (table.rows.length >= limit) return;
    const cells = read();
    if (rowidAlias >= 0 && cells[rowidAlias] === null) cells[rowidAlias] = rowid;
    while (table.columns.length < cells.length) table.columns.push(`column ${table.columns.length + 1}`);
    table.rows.push(cells.map((cell) => show(cell, cut)));
  });
}

/** The database's tables with their first `limit` rows, in the order the schema lists them, each text cut at `cut` characters. */
export function readSqlite(bytes: Uint8Array, limit = 200, cut = CELL_TEXT): SqliteTable[] {
  const db = open(bytes);
  const tables: SqliteTable[] = [];
  walk(db, 1, (_rowid, values) => {
    const [type, name, , root, sql] = values();
    if (type !== "table" || typeof name !== "string" || typeof root !== "number" || !root) return;
    const { columns, rowidAlias, withoutRowid } = columnsOf(typeof sql === "string" ? sql : "");
    const table: SqliteTable = { name, columns, rows: [], count: 0 };
    tables.push(table);
    if (withoutRowid) table.note = "A WITHOUT ROWID table, which the preview can't read";
    else {
      try {
        readTable(db, root, table, rowidAlias, limit, cut);
      } catch {
        table.note = "Part of this table couldn't be read";
      }
    }
  });
  return tables;
}
