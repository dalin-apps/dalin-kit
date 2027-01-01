/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeSearch, revealSetting, searchSettings, SETTING_TINT_ATTR, SETTINGS_FOLD_OPEN_EVENT, type SettingsEntry } from "./settings-search.js";

const ENTRIES: SettingsEntry[] = [
  { id: "undo-send", title: "Undo send", page: "sending", pageLabel: "Sending", aliases: ["recall", "unsend"] },
  { id: "quiet-from", title: "From", page: "notifications", pageLabel: "Notifications", group: "Quiet overnight", aliases: ["do not disturb"], fold: "quiet" },
  { id: "sounds", title: "Sounds when mail arrives", page: "notifications", pageLabel: "Notifications" },
  { id: "notify-send", title: "Send a notification for each message", page: "notifications", pageLabel: "Notifications" },
  { id: "send", title: "Send", page: "sending", pageLabel: "Sending" },
];

describe("searchSettings", () => {
  it("normalizes case, accents and punctuation", () => {
    expect(normalizeSearch("  Café /  Crème!  ")).toBe("cafe creme");
  });

  it("needs every word in the title, page, group or an alias", () => {
    expect(searchSettings("do not disturb", ENTRIES).map((e) => e.id)).toEqual(["quiet-from"]);
    expect(searchSettings("quiet from", ENTRIES).map((e) => e.id)).toEqual(["quiet-from"]);
    expect(searchSettings("notifications sounds", ENTRIES).map((e) => e.id)).toEqual(["sounds"]);
    expect(searchSettings("unsend", ENTRIES).map((e) => e.id)).toEqual(["undo-send"]);
    expect(searchSettings("zebra", ENTRIES)).toEqual([]);
    expect(searchSettings("   ", ENTRIES)).toEqual([]);
  });

  it("ranks title matches first: whole, start, inside, every word, then the registry's order", () => {
    expect(searchSettings("send", ENTRIES).map((e) => e.id)).toEqual(["send", "notify-send", "undo-send"]);
  });
});

describe("revealSetting", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  it("opens the fold, waits for the row, scrolls it to the middle, focuses and tints it", async () => {
    const fold = document.createElement("div");
    fold.dataset.settingsFold = "quiet";
    document.body.append(fold);
    const opened = vi.fn(() => {
      const row = document.createElement("div");
      row.dataset.setting = "quiet-from";
      row.scrollIntoView = vi.fn();
      fold.append(row);
    });
    fold.addEventListener(SETTINGS_FOLD_OPEN_EVENT, opened);
    expect(await revealSetting({ id: "quiet-from", fold: "quiet" })).toBe(true);
    const row = document.querySelector<HTMLElement>('[data-setting="quiet-from"]')!;
    expect(opened).toHaveBeenCalledOnce();
    expect(row.scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "auto" });
    expect(document.activeElement).toBe(row);
    expect(row.tabIndex).toBe(-1);
    expect(row.hasAttribute(SETTING_TINT_ATTR)).toBe(true);
  });

  it("gives up when the row never draws", async () => {
    expect(await revealSetting({ id: "missing" }, { timeoutMs: 30 })).toBe(false);
  });
});
