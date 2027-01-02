/**
 * @vitest-environment jsdom
 *
 * `dialogOpen` on the kit's real dialog, not hand-built markup: Base UI's
 * dialog popup never says `aria-modal`, and the palette's `/` must still
 * stand down behind it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, settle, withDom } from "../../test/dom.js";
import { readFocusContext, registerCommands } from "../helpers/shortcuts.js";
import { Dialog, DialogContent, DialogTitle } from "./dialog.js";

withDom();
const off: Array<() => void> = [];
afterEach(() => off.splice(0).forEach((stop) => stop()));

describe("dialogOpen with the kit's dialog", () => {
  it("reads true while a kit dialog is open, and false once it has closed", async () => {
    const tree = (open: boolean) => (
      <Dialog open={open} layout="dialog">
        <DialogContent>
          <DialogTitle>Rename</DialogTitle>
        </DialogContent>
      </Dialog>
    );
    await mount(tree(true));
    await settle();
    expect(document.querySelector('[data-slot="dialog"]')?.getAttribute("aria-modal")).toBeNull();
    expect(readFocusContext({ target: document.body }).dialogOpen).toBe(true);
    await mount(tree(false));
    await settle(300);
    expect(readFocusContext({ target: document.body }).dialogOpen).toBe(false);
  });

  it("keeps / from opening the palette behind a kit dialog", async () => {
    const open = vi.fn();
    off.push(registerCommands({ "palette.open": open }));
    await mount(
      <Dialog open layout="dialog">
        <DialogContent>
          <DialogTitle>Rename</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    await settle();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "/", code: "Slash", bubbles: true, cancelable: true }));
    expect(open).not.toHaveBeenCalled();
  });
});
