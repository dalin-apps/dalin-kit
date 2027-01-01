/**
 * @vitest-environment jsdom
 *
 * The family's dialog and confirm, on the real Base UI dialog and the kit's
 * own sheet: focus on Cancel and back to the opener, one Escape per layer,
 * a key that lands the close at once, questions in line, and the sheet on
 * a phone.
 */
import { act, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { readCss, ruleFor } from "../../test/css.js";
import { click, key, mount, one, settle, withDom } from "../../test/dom.js";
import { alertDialogOpen, confirmOpen, confirmQueue, requestConfirm } from "../helpers/confirm.js";
import { ConfirmHost } from "./confirm-host.js";
import { Dialog, DialogAction, DialogClose, DialogContent, DialogFooter, DialogTitle } from "./dialog.js";

withDom();
afterEach(() => confirmQueue.reset());

const css = readCss("dialog");
const card = () => one("[role='alertdialog']");
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name) ?? null;

async function ask(question: string, options?: Parameters<typeof requestConfirm>[1]) {
  let answer!: Promise<boolean>;
  await act(async () => {
    answer = requestConfirm(question, options);
  });
  await settle();
  // Wrapped, so awaiting the ask does not wait for the answer.
  return { answer };
}

/** A click as a key sends it: Enter or Space on a focused button. */
async function keyClick(el: Element | null) {
  await act(async () => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
  });
  await settle();
}
/** A click as the mouse sends it. */
async function mouseClick(el: Element | null) {
  await act(async () => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
  });
}

describe("ConfirmHost", () => {
  it("draws the question as an alert dialog, with Cancel holding focus", async () => {
    await mount(<ConfirmHost layout="dialog" />);
    await ask("Delete this note for good?\nEar training log leaves the archive on every device.", {
      variant: "danger",
      confirmLabel: "Delete",
      details: "Its 2 attachments and its share link go with it.",
    });
    await settle();
    expect(card()).not.toBeNull();
    expect(one(".dl-dialog-title")?.textContent).toBe("Delete this note for good?");
    expect(one(".dl-dialog-description")?.textContent).toBe("Ear training log leaves the archive on every device.");
    expect(one(".dl-dialog-details")?.textContent).toBe("Its 2 attachments and its share link go with it.");
    expect(document.activeElement).toBe(button("Cancel"));
    expect(button("Delete")?.dataset.variant).toBe("danger");
    expect(card()?.getAttribute("aria-labelledby")).toBe(one(".dl-dialog-title")?.id);
  });

  it("puts focus on the act when asked", async () => {
    await mount(<ConfirmHost layout="dialog" />);
    await ask("Send it now?", { initialFocus: "confirm", confirmLabel: "Send" });
    await settle();
    expect(document.activeElement).toBe(button("Send"));
  });

  it("answers true for the act and false for Cancel", async () => {
    await mount(<ConfirmHost layout="dialog" />);
    const { answer: yes } = await ask("Archive it?", { confirmLabel: "Archive" });
    await click(button("Archive"));
    await expect(yes).resolves.toBe(true);
    await settle(150);
    const { answer: no } = await ask("Archive it?", { confirmLabel: "Archive" });
    await click(button("Cancel"));
    await expect(no).resolves.toBe(false);
  });

  it("answers false on Escape, and a held Escape closes nothing more", async () => {
    let outer = 0;
    window.addEventListener("keydown", () => outer++);
    await mount(<ConfirmHost layout="dialog" />);
    const { answer } = await ask("Leave without saving?");
    await key("Escape", card(), { repeat: true });
    expect(card()).not.toBeNull();
    await key("Escape", card());
    await expect(answer).resolves.toBe(false);
  });

  it("lands a close from a key at once, and fades one from a click", async () => {
    // Whether the card was marked to land at once, on its way out.
    const marked = async (close: (el: Element | null) => Promise<void>) => {
      let seen = false;
      const watch = new MutationObserver((records) => {
        for (const record of records) {
          const el = record.target as Element;
          if (record.attributeName === "data-instant" && el.classList.contains("dl-dialog") && el.hasAttribute("data-instant"))
            seen = true;
        }
      });
      watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-instant"] });
      await close(button("Cancel"));
      await settle(150);
      watch.disconnect();
      return seen;
    };
    await mount(<ConfirmHost layout="dialog" />);
    await ask("First?");
    expect(await marked(keyClick)).toBe(true);
    await ask("Second?");
    expect(await marked(mouseClick)).toBe(false);
    await ask("Third?");
    expect(await marked(async () => key("Escape", card()))).toBe(true);
  });

  it("gives focus back to the control that asked", async () => {
    function Page() {
      return (
        <>
          <button type="button" id="opener" onClick={() => void requestConfirm("Delete?", { confirmLabel: "Delete" })}>
            Trash
          </button>
          <ConfirmHost layout="dialog" />
        </>
      );
    }
    await mount(<Page />);
    const opener = one<HTMLButtonElement>("#opener")!;
    opener.focus();
    await click(opener);
    await settle();
    expect(document.activeElement).toBe(button("Cancel"));
    await key("Escape", card());
    await settle(150);
    expect(document.activeElement).toBe(opener);
  });

  it("shows questions in line, first in first out", async () => {
    await mount(<ConfirmHost layout="dialog" />);
    const { answer: first } = await ask("First?", { confirmLabel: "Yes" });
    const { answer: second } = await ask("Second?", { confirmLabel: "Yes" });
    expect(one(".dl-dialog-title")?.textContent).toBe("First?");
    await click(button("Yes"));
    await expect(first).resolves.toBe(true);
    await settle(150);
    expect(one(".dl-dialog-title")?.textContent).toBe("Second?");
    await click(button("Cancel"));
    await expect(second).resolves.toBe(false);
  });

  it("says a confirm is open, so global shortcuts can stand down", async () => {
    await mount(<ConfirmHost layout="dialog" />);
    expect(confirmOpen()).toBe(false);
    expect(alertDialogOpen()).toBe(false);
    await ask("Delete?");
    expect(confirmOpen()).toBe(true);
    expect(alertDialogOpen()).toBe(true);
  });

  it("answers every waiting question false when it unmounts", async () => {
    await mount(<ConfirmHost layout="dialog" />);
    const { answer: first } = await ask("First?");
    const { answer: second } = await ask("Second?");
    await mount(null);
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(false);
  });

  it("is the kit's sheet on a phone, with the act stacked over Cancel", async () => {
    await mount(<ConfirmHost layout="sheet" />);
    await ask("Delete this note for good?", { variant: "danger", confirmLabel: "Delete" });
    await settle();
    const sheet = one(".dl-sheet");
    expect(sheet?.classList.contains("dl-dialog-sheet")).toBe(true);
    expect(sheet?.getAttribute("role")).toBe("alertdialog");
    expect(one(".dl-dialog-footer")?.dataset.layout).toBe("sheet");
    expect(document.activeElement).toBe(button("Cancel"));
  });
});

describe("Dialog", () => {
  it("keeps one Escape to one layer: the top dialog closes, the one under it stays", async () => {
    function Stack() {
      const [outer, setOuter] = useState(true);
      const [inner, setInner] = useState(true);
      return (
        <Dialog open={outer} onOpenChange={setOuter} layout="dialog">
          <DialogContent className="outer">
            <DialogTitle>Outer</DialogTitle>
            <Dialog open={inner} onOpenChange={setInner} layout="dialog">
              <DialogContent className="inner">
                <DialogTitle>Inner</DialogTitle>
                <DialogFooter>
                  <DialogClose>Cancel</DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </DialogContent>
        </Dialog>
      );
    }
    await mount(<Stack />);
    await settle();
    await key("Escape", one(".inner"));
    await settle(150);
    expect(one(".inner")).toBeNull();
    expect(one(".outer")).not.toBeNull();
  });

  it("does not close for a press on the dim when told not to", async () => {
    function Sticky() {
      const [open, setOpen] = useState(true);
      return (
        <Dialog open={open} onOpenChange={setOpen} layout="dialog" dismissOnOutsidePress={false}>
          <DialogContent>
            <DialogTitle>Stay</DialogTitle>
            <DialogFooter>
              <DialogAction onClick={() => setOpen(false)}>Done</DialogAction>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      );
    }
    await mount(<Sticky />);
    await settle();
    const scrim = one(".dl-dialog-scrim")!;
    await act(async () => {
      scrim.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      scrim.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      scrim.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(one(".dl-dialog")).not.toBeNull();
  });
});

describe("dialog.css", () => {
  it("has no entrance: nothing is drawn for the starting style", () => {
    expect(css).not.toContain("data-starting-style");
  });
  it("fades out over the family's close time, on the family's curve", () => {
    const card = ruleFor(css, ".dl-dialog");
    expect(card).toMatch(/transition: opacity var\(--dl-t-close, 110ms\) var\(--dl-ease/);
    expect(css).toMatch(/:is\(\.dl-dialog, \.dl-dialog-scrim\)\[data-ending-style\] \{\s*opacity: 0;/);
  });
  it("lands at once from a key and under reduced motion", () => {
    expect(css).toMatch(/\[data-instant\],\s*html\[data-input="keyboard"\] :is\(\.dl-dialog, \.dl-dialog-scrim\)/);
    expect(css).toContain("prefers-reduced-motion: reduce");
  });
  it("sits on the settled corners with a solid edge", () => {
    const card = ruleFor(css, ".dl-dialog");
    expect(card).toContain("border-radius: var(--dl-r-card, 10px)");
    expect(card).toContain("border: 1px solid var(--dl-overlay-edge, #3d3d3d)");
    expect(ruleFor(css, ".dl-dialog-button")).toContain("border-radius: var(--dl-r-control, 7px)");
  });
  it("stacks the phone's buttons full width at 44px", () => {
    expect(ruleFor(css, '.dl-dialog-footer[data-layout="sheet"]')).toContain("flex-direction: column-reverse");
    expect(ruleFor(css, '.dl-dialog-footer[data-layout="sheet"] .dl-dialog-button')).toContain("min-height: 44px");
  });
});
