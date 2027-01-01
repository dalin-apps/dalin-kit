/**
 * @vitest-environment jsdom
 *
 * The image preview's stage in the page: the keys, the bar and the set.
 */
import { act, useState } from "react";
import { describe, expect, it } from "vitest";
import { key, mount, one, settle, withDom } from "../../test/dom.js";
import { ImageDoc } from "./preview-doc-views.js";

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
