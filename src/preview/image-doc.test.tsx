/**
 * @vitest-environment jsdom
 *
 * The image preview's stage in the page: the keys, the bar and the set.
 */
import { act, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { all, key, mount, one, settle, withDom } from "../../test/dom.js";
import { ImageDoc } from "./preview-doc-views.js";

const flattened = vi.hoisted(() => ({ calls: [] as Array<{ marks: ReadonlyArray<{ kind: string }>; name: string }> }));
vi.mock("./image-flatten.js", async (load) => ({
  ...(await load<typeof import("./image-flatten.js")>()),
  flattenMarkup: async (input: { marks: ReadonlyArray<{ kind: string }>; name: string }) => {
    flattened.calls.push(input);
    return { blob: new Blob(["marked"], { type: "image/jpeg" }), name: "Chapel stage marked.jpg", type: "image/jpeg", width: 1000, height: 600 };
  },
}));

withDom();

const label = () => one(".mv-doc-btn--label")?.textContent;

function Gallery() {
  const items = [
    { url: "data:image/png;base64,a", name: "Chapel stage.jpg" },
    { url: "data:image/png;base64,b", name: "Stage plot.png" },
  ];
  const [index, setIndex] = useState(0);
  const item = items[index]!;
  return <ImageDoc key={item.url} url={item.url} name={item.name} onFail={() => {}} set={{ items, index, onIndexChange: setIndex }} />;
}

describe("ImageDoc", () => {
  it("zooms from the keys and fits again on 0", async () => {
    await mount(<ImageDoc url="data:image/png;base64,a" name="Chapel stage.jpg" onFail={() => {}} />);
    const stage = one(".mv-img-stage")!;
    expect(label()).toBe("Fit");
    await key("+", stage);
    expect(label()).toBe("125%");
    expect(stage.hasAttribute("data-zoomed")).toBe(true);
    await key("0", stage);
    expect(label()).toBe("Fit");
    await key("Enter", stage);
    expect(label()).toBe("200%");
  });

  it("toggles the fit and 2x from the bar's label", async () => {
    await mount(<ImageDoc url="data:image/png;base64,a" name="Chapel stage.jpg" onFail={() => {}} />);
    await act(async () => one<HTMLButtonElement>(".mv-doc-btn--label")!.click());
    expect(label()).toBe("200%");
    await act(async () => one<HTMLButtonElement>(".mv-doc-btn--label")!.click());
    expect(label()).toBe("Fit");
  });

  it("steps through a set with the side arrows and the pager", async () => {
    await mount(<Gallery />);
    expect(one(".mv-doc-pager")?.textContent).toContain("1 of 2");
    await key("ArrowRight", one(".mv-img-stage"));
    await settle();
    expect(one(".mv-doc-pager")?.textContent).toContain("2 of 2");
    expect(one<HTMLImageElement>(".mv-doc-img")?.alt).toBe("Stage plot.png");
    await key("ArrowRight", one(".mv-img-stage"));
    expect(one(".mv-doc-pager")?.textContent).toContain("2 of 2");
    await key("ArrowLeft", one(".mv-img-stage"));
    expect(one(".mv-doc-pager")?.textContent).toContain("1 of 2");
  });
});

/** The picture loads at 1000 by 600, drawn at 500 by 300 from the page's top left. */
async function loadPicture() {
  const img = one<HTMLImageElement>(".mv-doc-img")!;
  Object.defineProperty(img, "naturalWidth", { value: 1000, configurable: true });
  Object.defineProperty(img, "naturalHeight", { value: 600, configurable: true });
  await act(async () => {
    img.dispatchEvent(new Event("load"));
  });
}

function pointer(type: string, x: number, y: number) {
  const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1, isPrimary: true, pointerType: "mouse" };
  const event = typeof PointerEvent === "function" ? new PointerEvent(type, init) : new MouseEvent(type, init);
  if (typeof PointerEvent !== "function") Object.assign(event, { pointerId: 1, isPrimary: true, pointerType: "mouse" });
  return event;
}
async function drag(from: [number, number], to: [number, number]) {
  const layer = one<SVGSVGElement>(".mv-mark-layer")!;
  layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 500, height: 300, right: 500, bottom: 300, x: 0, y: 0, toJSON: () => ({}) });
  await act(async () => {
    layer.dispatchEvent(pointer("pointerdown", ...from));
    layer.dispatchEvent(pointer("pointermove", (from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
    layer.dispatchEvent(pointer("pointermove", ...to));
    layer.dispatchEvent(pointer("pointerup", ...to));
  });
  await settle();
}

const markUp = () => all<HTMLButtonElement>(".mv-doc-bar button").find((b) => b.textContent === "Mark up");
const pressed = () => one(".mv-doc-bar [aria-pressed='true']:not(.mv-mark-ink)")?.getAttribute("aria-label");

describe("ImageDoc markup", () => {
  it("has no Mark up when the app takes no copy", async () => {
    await mount(<ImageDoc url="data:image/png;base64,a" name="Chapel stage.jpg" onFail={() => {}} />);
    await loadPicture();
    expect(markUp()).toBeUndefined();
  });

  it("swaps the zoom and the pager for the tools, and Escape leaves with no copy", async () => {
    const changes: boolean[] = [];
    const done = vi.fn();
    const closed = vi.fn();
    const stepped = vi.fn();
    document.addEventListener("keydown", (event) => event.key === "Escape" && closed());
    window.addEventListener("keydown", (event) => event.key === "ArrowRight" && stepped());
    function Marked() {
      const [index, setIndex] = useState(0);
      const items = [
        { url: "data:image/png;base64,a", name: "Chapel stage.jpg" },
        { url: "data:image/png;base64,b", name: "Stage plot.png" },
      ];
      return <ImageDoc url={items[index]!.url} name="Chapel stage.jpg" onFail={() => {}} set={{ items, index, onIndexChange: setIndex }} onMarkupDone={done} onMarkingChange={(on) => changes.push(on)} />;
    }
    await mount(<Marked />);
    await loadPicture();
    expect(one(".mv-doc-pager")).not.toBeNull();
    await act(async () => markUp()!.click());
    await settle();

    expect(one(".mv-doc--image")!.hasAttribute("data-marking")).toBe(true);
    expect(one(".mv-doc-pager")).toBeNull();
    expect(one("[aria-label='Zoom in']")).toBeNull();
    expect(all(".mv-doc-bar button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual([
      "Draw (D)",
      "Arrow (A)",
      "Text (T)",
      "Erase (E)",
      "Red ink",
      "Yellow ink",
      "Blue ink",
      "White ink",
      "Undo",
      "Done",
    ]);
    expect(pressed()).toBe("Arrow (A)");
    expect(changes).toEqual([false, true]);

    const stage = one(".mv-img-stage")!;
    await key("d", stage);
    expect(pressed()).toBe("Draw (D)");
    await key("e", stage);
    expect(pressed()).toBe("Erase (E)");
    await act(async () => one<HTMLButtonElement>("[aria-label='Blue ink']")!.click());
    expect(pressed()).toBe("Draw (D)");
    await key("ArrowRight", stage);
    expect(stepped).not.toHaveBeenCalled();

    await key("Escape", stage);
    expect(closed).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
    expect(one(".mv-doc--image")!.hasAttribute("data-marking")).toBe(false);
    expect(one(".mv-doc-pager")?.textContent).toContain("1 of 2");
    expect(changes.at(-1)).toBe(false);
    // Out of markup, Escape is the app's again.
    await key("Escape", stage);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it("draws, undoes, and hands the app the copy with a toast on Done", async () => {
    const done = vi.fn((_blob: Blob, info: { name: string; toast: (m: string) => void }) => {
      expect(info.name).toBe("Chapel stage marked.jpg");
    });
    await mount(<ImageDoc url="data:image/png;base64,a" name="Chapel stage.jpg" onFail={() => {}} onMarkupDone={done} />);
    await loadPicture();
    await act(async () => markUp()!.click());
    await settle();
    const undo = () => one<HTMLButtonElement>("[aria-label='Undo']")!;
    expect(undo().disabled).toBe(true);

    await drag([100, 100], [300, 100]);
    const arrow = one(".mv-mark-layer path")!;
    // Marks live in the picture's pixels: twice the 500px it is drawn at.
    expect(arrow.getAttribute("d")!.startsWith("M 200 200 L 600 200")).toBe(true);
    expect(arrow.getAttribute("stroke-width")).toBe("10");
    expect(undo().disabled).toBe(false);

    await key("z", one(".mv-img-stage"), { ctrlKey: true });
    expect(one(".mv-mark-layer path")).toBeNull();

    await key("d", one(".mv-img-stage"));
    await drag([50, 50], [80, 90]);
    expect(all(".mv-mark-layer path")).toHaveLength(1);
    await act(async () => one<HTMLButtonElement>(".mv-mark-done")!.click());
    await settle();
    expect(flattened.calls.at(-1)?.marks.map((m) => m.kind)).toEqual(["draw"]);
    expect(done).toHaveBeenCalledTimes(1);
    expect(done.mock.calls[0]![0]).toBeInstanceOf(Blob);
    expect(one(".mv-doc--image")!.hasAttribute("data-marking")).toBe(false);
  });

  it("stays in markup with the marks kept when the app says the copy wasn't kept", async () => {
    await mount(<ImageDoc url="data:image/png;base64,a" name="Chapel stage.jpg" onFail={() => {}} onMarkupDone={() => false} />);
    await loadPicture();
    await act(async () => markUp()!.click());
    await settle();
    await drag([100, 100], [300, 100]);
    await key("Enter", one(".mv-img-stage"));
    await settle();
    expect(one(".mv-doc--image")!.hasAttribute("data-marking")).toBe(true);
    expect(all(".mv-mark-layer path")).toHaveLength(1);
    expect(one<HTMLButtonElement>(".mv-mark-done")!.textContent).toBe("Done");
  });

  it("leaves at once on Done with nothing drawn", async () => {
    const done = vi.fn();
    await mount(<ImageDoc url="data:image/png;base64,a" name="Chapel stage.jpg" onFail={() => {}} onMarkupDone={done} />);
    await loadPicture();
    await act(async () => markUp()!.click());
    await settle();
    await act(async () => one<HTMLButtonElement>(".mv-mark-done")!.click());
    await settle();
    expect(done).not.toHaveBeenCalled();
    expect(one(".mv-doc--image")!.hasAttribute("data-marking")).toBe(false);
  });
});
