/**
 * @vitest-environment jsdom
 *
 * The keycaps and the tooltip key read their chord from the shortcut table.
 */
import { afterEach, describe, expect, it } from "vitest";
import { mount, withDom } from "../../test/dom.js";
import { FAMILY_SHORTCUTS, createShortcutTable, setShortcutTable, shortcutCaps, commandLabel } from "../helpers/shortcuts.js";
import { TipKey } from "../helpers/tip-key.js";
import { Kbd } from "./kbd.js";

withDom();
afterEach(() => setShortcutTable(createShortcutTable(FAMILY_SHORTCUTS)));

describe("keycaps from the table", () => {
  it("draws a command's caps for the platform", async () => {
    const host = await mount(<Kbd command="settings.open" />);
    expect([...host.querySelectorAll(".dl-kbd-key")].map((k) => k.textContent)).toEqual(shortcutCaps("settings.open"));
  });
  it("follows the table when the app's own replaces it", async () => {
    setShortcutTable(createShortcutTable([{ command: "mail.archive", keys: ["E"] }]));
    const host = await mount(<Kbd command="mail.archive" />);
    expect(host.textContent).toBe("E");
  });
  it("draws nothing for a command with no key", async () => {
    const host = await mount(<Kbd command="nothing.here" />);
    expect(host.innerHTML).toBe("");
  });
  it("writes the tooltip key from the table", async () => {
    const host = await mount(<TipKey command="account.open" />);
    expect(host.textContent).toBe(` · ${commandLabel("account.open")}`);
  });
});
