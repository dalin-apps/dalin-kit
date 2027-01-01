/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createClosedViews, planReopen, pushClosed, type ClosedView, type ReopenState } from "./closed-views.js";
import { createSearchHistory, readQueries, rememberQuery } from "./search-history.js";

const entry = (id: string, owner = id, target = id): ClosedView<{ scroll: number }> => ({ id, owner, target, view: { scroll: 0 }, closedAt: 0 });

afterEach(() => localStorage.clear());

describe("closed views", () => {
  it("keeps the last 20, newest first, one entry per target", () => {
    let stack: ClosedView<{ scroll: number }>[] = [];
    for (let i = 0; i < 25; i++) stack = pushClosed(stack, entry(`e${i}`, "page", `t${i % 22}`));
    expect(stack).toHaveLength(20);
    expect(stack[0]!.id).toBe("e24");
    expect(new Set(stack.map((e) => e.target)).size).toBe(20);
    stack = pushClosed(stack, entry("again", "page", "t23"));
    expect(stack.filter((e) => e.target === "t23").map((e) => e.id)).toEqual(["again"]);
  });

  it("drops the gone and the already open, skips the not-ready without losing it, restores the first ready", () => {
    const states: Record<string, ReopenState> = { a: "gone", b: "not-ready", c: "open", d: "ready", e: "ready" };
    const plan = planReopen(["a", "b", "c", "d", "e"].map((id) => entry(id)), (e) => states[e.id]!);
    expect(plan.drop).toEqual(["a", "c"]);
    expect(plan.restore?.id).toBe("d");
    expect(planReopen([entry("b")], () => "not-ready")).toEqual({ drop: [], restore: null });
  });

  it("reopens from the store, takes the restored entry off, and keeps the stack across a reload", () => {
    const isView = (v: unknown): v is { scroll: number } => typeof (v as { scroll?: unknown })?.scroll === "number";
    const closed = createClosedViews({ storageKey: "test:closed", isView });
    closed.remember({ owner: "folder-1", target: "tab-a", view: { scroll: 10 } });
    closed.remember({ owner: "folder-2", target: "tab-b", view: { scroll: 20 } });
    closed.remember({ owner: "folder-3", target: "tab-c", view: { scroll: 30 } });
    const restore = vi.fn();
    // tab-c's folder is still loading, tab-b's was deleted: tab-a comes back.
    const state = (e: ClosedView<{ scroll: number }>): ReopenState => (e.target === "tab-c" ? "not-ready" : e.target === "tab-b" ? "gone" : "ready");
    expect(closed.reopen(state, restore)).toBe(true);
    expect(restore.mock.calls[0]![0].view).toEqual({ scroll: 10 });
    expect(closed.get().map((e) => e.target)).toEqual(["tab-c"]);
    localStorage.setItem("test:closed", JSON.stringify([...JSON.parse(localStorage.getItem("test:closed")!), { id: "bad", owner: "x", target: "y", closedAt: 0, view: "nope" }]));
    const reloaded = createClosedViews({ storageKey: "test:closed", isView });
    expect(reloaded.get().map((e) => e.target)).toEqual(["tab-c"]);
    expect(reloaded.reopen(() => "not-ready", restore)).toBe(false);
    reloaded.forget("tab-c");
    expect(reloaded.get()).toEqual([]);
  });
});

describe("search history", () => {
  it("keeps the last 10 queries, newest first, trimmed and once each", () => {
    let h: string[] = [];
    for (let i = 0; i < 12; i++) h = rememberQuery(h, ` q${i} `);
    expect(h).toHaveLength(10);
    expect(h[0]).toBe("q11");
    expect(rememberQuery(h, "q5")[0]).toBe("q5");
    expect(rememberQuery(h, "q5").filter((q) => q === "q5")).toHaveLength(1);
    expect(rememberQuery(h, "   ")).toEqual(h);
    expect(readQueries(["a", " a ", 3, "", "b"])).toEqual(["a", "b"]);
    expect(readQueries("nope")).toEqual([]);
  });

  it("stores, clears, and hears another tab", () => {
    const history = createSearchHistory("test:searches");
    const heard = vi.fn();
    history.subscribe(heard);
    history.remember("stage plot");
    history.remember("set list");
    expect(history.get()).toEqual(["set list", "stage plot"]);
    expect(JSON.parse(localStorage.getItem("test:searches")!)).toEqual(["set list", "stage plot"]);
    localStorage.setItem("test:searches", JSON.stringify(["from another tab"]));
    window.dispatchEvent(new StorageEvent("storage", { key: "test:searches" }));
    expect(history.get()).toEqual(["from another tab"]);
    history.clear();
    expect(history.get()).toEqual([]);
    expect(heard).toHaveBeenCalledTimes(4);
  });
});
