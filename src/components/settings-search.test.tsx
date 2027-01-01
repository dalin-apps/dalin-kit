/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { all, key, mount, one, withDom } from "../../test/dom.js";
import { SETTINGS_FOLD_OPEN_EVENT, type SettingsEntry } from "../helpers/settings-search.js";
import { SettingsFold, SettingsRailSearch } from "./settings-search.js";

withDom();

const ENTRIES: SettingsEntry[] = [
  { id: "undo-send", title: "Undo send", page: "sending", pageLabel: "Sending" },
  { id: "quiet-from", title: "From", page: "notifications", pageLabel: "Notifications", group: "Quiet overnight", aliases: ["do not disturb"], fold: "quiet" },
];

const type = async (text: string) => {
  const input = one<HTMLInputElement>(".dl-settings-search-field input")!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return input;
};

describe("SettingsRailSearch", () => {
  it("swaps the rail for results with their page, and a pick clears the field and hands over the setting", async () => {
    const onPick = vi.fn(() => false as const);
    await mount(
      <SettingsRailSearch entries={ENTRIES} onPick={onPick}>
        <nav className="rail">Sending · Notifications</nav>
      </SettingsRailSearch>,
    );
    expect(one(".rail")).not.toBeNull();
    const input = await type("do not disturb");
    expect(one(".rail")).toBeNull();
    expect(all(".dl-settings-result").map((r) => r.textContent)).toEqual(["FromNotifications"]);
    expect(input.getAttribute("aria-activedescendant")).toBe(one(".dl-settings-result")!.id);
    await key("Enter", input);
    expect(onPick).toHaveBeenCalledWith(ENTRIES[1]);
    expect(input.value).toBe("");
    expect(one(".rail")).not.toBeNull();
  });

  it("moves through results with the arrows, says when nothing matches, and Escape clears first", async () => {
    const onPick = vi.fn(() => false as const);
    await mount(
      <SettingsRailSearch entries={ENTRIES} onPick={onPick}>
        <nav className="rail" />
      </SettingsRailSearch>,
    );
    const input = await type("n");
    expect(all(".dl-settings-result")).toHaveLength(2);
    await key("ArrowDown", input);
    expect(all(".dl-settings-result")[1]!.getAttribute("aria-selected")).toBe("true");
    await key("ArrowDown", input);
    expect(all(".dl-settings-result")[0]!.getAttribute("aria-selected")).toBe("true");
    await type("zebra");
    expect(one(".dl-settings-results-empty")?.textContent).toBe("No setting matches “zebra”");
    await key("Escape", input);
    expect(input.value).toBe("");
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe("SettingsFold", () => {
  it("shows its summary while folded and opens for a jump", async () => {
    await mount(
      <SettingsFold id="quiet" title="Quiet overnight" summary="10 PM to 7 AM">
        <div data-setting="quiet-from">From</div>
      </SettingsFold>,
    );
    expect(one(".dl-settings-fold-summary")?.textContent).toBe("10 PM to 7 AM");
    expect(one('[data-setting="quiet-from"]')).toBeNull();
    await act(async () => one("[data-settings-fold]")!.dispatchEvent(new CustomEvent(SETTINGS_FOLD_OPEN_EVENT)));
    expect(one('[data-setting="quiet-from"]')).not.toBeNull();
    expect(one(".dl-settings-fold-toggle")?.getAttribute("aria-expanded")).toBe("true");
    expect(one(".dl-settings-fold-summary")).toBeNull();
  });
});
