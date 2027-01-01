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
export declare function isSqlite(bytes: Uint8Array): boolean;
/** A varint: big-endian seven bits a byte, the ninth byte whole. */
export declare function varint(bytes: Uint8Array, at: number): [value: number, length: number];
/** Column names from a CREATE TABLE statement, and which one is the rowid's alias. */
export declare function columnsOf(sql: string): {
    columns: string[];
    rowidAlias: number;
    withoutRowid: boolean;
};
/** The database's tables with their first `limit` rows, in the order the schema lists them, each text cut at `cut` characters. */
export declare function readSqlite(bytes: Uint8Array, limit?: number, cut?: number): SqliteTable[];
//# sourceMappingURL=preview-sqlite.d.ts.map