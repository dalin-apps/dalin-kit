import { describe, expect, it, vi } from "vitest";
import { searchHistorySource } from "./search-history-source.js";

describe("searchHistorySource", () => {
  it("offers previous queries and Clear when search opens, restores one on pick, and steps aside once a word is typed", () => {
    const restore = vi.fn();
    const clear = vi.fn();
    const source = searchHistorySource(["set list", "stage plot"], { clear }, { restore });
    const rows = source.search("", new AbortController().signal) as Array<{ title: string; keepOpen?: boolean; onSelect?: () => void }>;
    expect(source.heading).toBe("Recent searches");
    expect(rows.map((r) => r.title)).toEqual(["set list", "stage plot", "Clear search history"]);
    expect(rows.every((r) => r.keepOpen)).toBe(true);
    rows[1]!.onSelect!();
    expect(restore).toHaveBeenCalledWith("stage plot");
    rows[2]!.onSelect!();
    expect(clear).toHaveBeenCalledOnce();
    expect(source.search("set", new AbortController().signal)).toEqual([]);
    expect(searchHistorySource([], { clear }, { restore }).search("", new AbortController().signal)).toEqual([]);
  });
});
