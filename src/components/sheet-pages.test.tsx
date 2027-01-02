/**
 * @vitest-environment jsdom
 *
 * Pages inside the sheet: what is drawn at rest, where focus goes each
 * way, Escape and the system's back going back one page, the one history
 * entry for the whole stack, and the drag from the left edge. The real
 * Base UI Drawer runs under it. jsdom has no Web Animations, so each turn
 * lands at once, the way reduced motion has it.
 */
import { act, useState, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { readCss, ruleFor, rulesWith, splitList } from "../../test/css.js";
import { click, key, mount, one, settle, withDom } from "../../test/dom.js";
import { Sheet, SheetBody, SheetContent, SheetTitle, type SheetProps } from "./sheet.js";
import { SheetPage, SheetPages, useSheetPages } from "./sheet-pages.js";

withDom();

const css = readCss("sheet");
const layers = (): unknown[] => ((window.history.state as { dalinKit?: unknown[] } | null)?.dalinKit ?? []);
const page = (name: string) => one(`[data-dl-page="${name}"]`);
const shown = () =>
  [...document.querySelectorAll<HTMLElement>("[data-dl-page]")].filter((el) => !el.hidden).map((el) => el.dataset.dlPage);

function EventPage(): ReactNode {
  const pages = useSheetPages();
  return (
    <SheetPage page="event">
      <SheetBody>
        <button type="button" id="repeat-row" onClick={() => pages.push("repeat")}>
          Repeat
        </button>
      </SheetBody>
    </SheetPage>
  );
}

function RepeatPage({ onPick }: { onPick: (rule: string) => void }): ReactNode {
  const pages = useSheetPages();
  return (
    <SheetPage page="repeat" title="Repeat">
      <SheetBody>
        <button
          type="button"
          id="weekly"
          onClick={() => {
            onPick("weekly");
            pages.back();
          }}
        >
          Weekly
        </button>
        <button type="button" id="custom-row" onClick={() => pages.push("custom")}>
          Custom
        </button>
      </SheetBody>
    </SheetPage>
  );
}

function CustomPage({ onPick }: { onPick: (rule: string) => void }): ReactNode {
  const pages = useSheetPages();
  return (
    <SheetPage page="custom" title="Custom repeat">
      <SheetBody>
        <button
          type="button"
          id="done"
          onClick={() => {
            onPick("custom");
            pages.popTo();
          }}
        >
          Done
        </button>
      </SheetBody>
    </SheetPage>
  );
}

type DemoProps = Partial<SheetProps> & { log?: string[]; stacks?: string[][] };

function Demo({ log = [], stacks, ...props }: DemoProps): ReactNode {
  const [open, setOpen] = useState(true);
  const [rule, setRule] = useState("never");
  return (
    <Sheet
      open={open}
      onOpenChange={(next, details) => {
        log.push(`${next ? "open" : "close"}:${details.reason}`);
        setOpen(next);
      }}
      {...props}
    >
      <SheetContent>
        <header className="event-head">
          <SheetTitle>Wind ensemble rehearsal</SheetTitle>
          <p id="rule">{rule}</p>
        </header>
        <SheetPages root="event" onChange={(stack) => stacks?.push([...stack])}>
          <EventPage />
          <RepeatPage onPick={setRule} />
          <CustomPage onPick={setRule} />
        </SheetPages>
      </SheetContent>
    </Sheet>
  );
}

async function open(props: DemoProps = {}): Promise<string[]> {
  const log = props.log ?? [];
  await mount(<Demo {...props} log={log} />);
  await settle(60);
  return log;
}

async function openRepeat(): Promise<void> {
  const row = one("#repeat-row")!;
  row.focus();
  await click(row);
}

describe("<SheetPages>, at rest", () => {
  it("draws the root alone, under the header, and no other page until it opens", async () => {
    await open();
    expect(one(".event-head")).not.toBeNull();
    expect(shown()).toEqual(["event"]);
    expect(page("repeat")).toBeNull();
    expect(one(".dl-sheet-pages")?.hasAttribute("data-deep")).toBe(false);
  });

  it("shows only the page on show, and keeps the pages under it drawn but hidden and inert", async () => {
    await open();
    await openRepeat();
    expect(shown()).toEqual(["repeat"]);
    expect(page("event")?.hidden).toBe(true);
    expect(page("event")?.inert).toBe(true);
    expect(one(".dl-sheet-pages")?.hasAttribute("data-deep")).toBe(true);
    // The header stays where it was.
    expect(one(".event-head")?.textContent).toContain("Wind ensemble rehearsal");
  });

  it("names a page by its title, with a back chevron before it", async () => {
    await open();
    await openRepeat();
    const section = page("repeat")!;
    const title = section.querySelector(".dl-sheet-page-title")!;
    expect(section.getAttribute("aria-labelledby")).toBe(title.id);
    expect(title.textContent).toBe("Repeat");
    expect(section.querySelector(".dl-sheet-page-back")?.getAttribute("aria-label")).toBe("Back");
  });

  it("draws the back chevron with no box behind it, at rest or under the pointer", () => {
    const back = rulesWith(css, ".dl-sheet-page-back")
      .filter(([list]) => splitList(list).includes(".dl-sheet-page-back"))
      .map(([, body]) => body)
      .join("\n");
    expect(back).toContain("background: none");
    expect(back).toContain("width: 44px");
    expect(rulesWith(css, ".dl-sheet-page-back:hover").every(([, body]) => !body.includes("background"))).toBe(true);
  });

  it("clips with overflow: clip, which nothing can scroll", () => {
    const rule = ruleFor(css, ".dl-sheet-pages");
    expect(rule).toMatch(/overflow:\s*clip/);
    expect(rule).not.toMatch(/overflow:\s*hidden/);
  });
});

describe("<SheetPages>, focus", () => {
  it("moves focus to the new page's title, and back to the row that opened it", async () => {
    await open();
    await openRepeat();
    expect(document.activeElement?.textContent).toBe("Repeat");
    expect(document.activeElement?.className).toBe("dl-sheet-page-title");
    await click(page("repeat")!.querySelector(".dl-sheet-page-back"));
    expect(shown()).toEqual(["event"]);
    expect(document.activeElement?.id).toBe("repeat-row");
  });

  it("lets a page that went back leave the document once its turn is over", async () => {
    await open();
    await openRepeat();
    await click(page("repeat")!.querySelector(".dl-sheet-page-back"));
    await settle();
    expect(page("repeat")).toBeNull();
  });

  it("goes from two pages deep to the root in one move, focus on the row that started it", async () => {
    const stacks: string[][] = [];
    await open({ stacks });
    await openRepeat();
    const custom = one("#custom-row")!;
    custom.focus();
    await click(custom);
    expect(document.activeElement?.textContent).toBe("Custom repeat");
    await click(one("#done"));
    expect(shown()).toEqual(["event"]);
    expect(one("#rule")?.textContent).toBe("custom");
    expect(document.activeElement?.id).toBe("repeat-row");
    expect(stacks).toEqual([["event", "repeat"], ["event", "repeat", "custom"], ["event"]]);
  });
});

describe("<SheetPages>, going back", () => {
  it("takes Escape as one page back, and the sheet stays until the root", async () => {
    const log = await open();
    await openRepeat();
    await click(one("#custom-row"));
    await key("Escape");
    expect(shown()).toEqual(["repeat"]);
    await key("Escape");
    expect(shown()).toEqual(["event"]);
    expect(log).toEqual([]);
    expect(one(".dl-sheet")).not.toBeNull();
    await key("Escape");
    expect(log).toEqual(["close:escape-key"]);
  });

  it("goes back nothing on a held Escape", async () => {
    await open();
    await openRepeat();
    await key("Escape", null, { repeat: true });
    expect(shown()).toEqual(["repeat"]);
  });

  it("holds one entry of its own for the whole stack where the sheet holds none", async () => {
    await open();
    expect(layers()).toHaveLength(0);
    await openRepeat();
    expect(layers()).toHaveLength(1);
    await click(one("#custom-row"));
    expect(layers()).toHaveLength(1);
    await act(async () => window.history.back());
    await settle(80);
    expect(shown()).toEqual(["repeat"]);
    expect(layers()).toHaveLength(1);
    await act(async () => window.history.back());
    await settle(80);
    expect(shown()).toEqual(["event"]);
    expect(layers()).toHaveLength(0);
    expect(one(".dl-sheet")).not.toBeNull();
  });

  it("takes its entry off when a page goes back from the screen", async () => {
    await open();
    await openRepeat();
    expect(layers()).toHaveLength(1);
    await click(page("repeat")!.querySelector(".dl-sheet-page-back"));
    await settle(80);
    expect(layers()).toHaveLength(0);
  });

  it("shares the sheet's own entry where the sheet has `systemBack`", async () => {
    const log = await open({ systemBack: true });
    expect(layers()).toHaveLength(1);
    await openRepeat();
    await click(one("#custom-row"));
    expect(layers()).toHaveLength(1);
    await act(async () => window.history.back());
    await settle(80);
    expect(shown()).toEqual(["repeat"]);
    expect(layers()).toHaveLength(1);
    await act(async () => window.history.back());
    await settle(80);
    expect(shown()).toEqual(["event"]);
    expect(log).toEqual([]);
    expect(layers()).toHaveLength(1);
    await act(async () => window.history.back());
    await settle(80);
    expect(log).toEqual(["close:system-back"]);
    expect(layers()).toHaveLength(0);
  });

  it("lets its entry go when the sheet closes with a page open", async () => {
    await open();
    await openRepeat();
    expect(layers()).toHaveLength(1);
    await mount(<p>gone</p>);
    await settle(80);
    expect(layers()).toHaveLength(0);
  });
});

/** A pointer event at a place on the screen, as a finger or a mouse makes one. */
function pointer(type: string, el: EventTarget, x: number, y: number, at: number): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperty(event, "pointerId", { value: 7 });
  Object.defineProperty(event, "isPrimary", { value: true });
  Object.defineProperty(event, "pointerType", { value: "touch" });
  Object.defineProperty(event, "timeStamp", { value: at });
  el.dispatchEvent(event);
}

async function edgeDrag(steps: readonly [x: number, y: number][], startX = 8): Promise<void> {
  const box = one(".dl-sheet-pages")!;
  Object.defineProperty(box, "offsetWidth", { value: 390, configurable: true });
  const target = page("repeat")!;
  let at = 1000;
  await act(async () => {
    pointer("pointerdown", target, startX, 400, at);
    for (const [x, y] of steps) pointer("pointermove", target, x, y, (at += 100));
    pointer("pointerup", target, steps[steps.length - 1]![0], steps[steps.length - 1]![1], (at += 100));
  });
  await settle();
}

describe("<SheetPages>, the drag from the left edge", () => {
  it("goes back one page once it passes a third of the width", async () => {
    await open();
    await openRepeat();
    await edgeDrag([
      [40, 402],
      [120, 404],
      [200, 404],
    ]);
    expect(shown()).toEqual(["event"]);
    expect(document.activeElement?.id).toBe("repeat-row");
  });

  it("settles back short of a third", async () => {
    await open();
    await openRepeat();
    await edgeDrag([
      [40, 402],
      [90, 404],
    ]);
    expect(shown()).toEqual(["repeat"]);
    expect(page("repeat")?.style.transform).toBe("");
    expect(one(".dl-sheet-pages")?.style.height).toBe("");
  });

  it("leaves a press away from the edge, and one that goes up or down, to the sheet", async () => {
    await open();
    await openRepeat();
    await edgeDrag(
      [
        [120, 402],
        [240, 404],
      ],
      60,
    );
    expect(shown()).toEqual(["repeat"]);
    await edgeDrag([
      [12, 440],
      [14, 520],
    ]);
    expect(shown()).toEqual(["repeat"]);
  });

  it("marks a press at the edge as the pages' sideways and the sheet's downward", async () => {
    await open();
    await openRepeat();
    const box = one(".dl-sheet-pages")!;
    await act(async () => pointer("pointerdown", page("repeat")!, 8, 400, 1000));
    expect(box.getAttribute("data-base-ui-swipe-ignore")).toBe("x");
    await act(async () => pointer("pointerup", page("repeat")!, 8, 400, 1010));
    await act(async () => pointer("pointerdown", page("repeat")!, 100, 400, 1100));
    expect(box.hasAttribute("data-base-ui-swipe-ignore")).toBe(false);
  });
});
