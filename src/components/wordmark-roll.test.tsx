/**
 * @vitest-environment jsdom
 *
 * The wordmark's two rolls (0.19): the full one greets a launch alone, and
 * every unfold after it plays the short one. Which roll plays is
 * `useWordmarkRoll`, what each looks like is wordmark.css, and the width a
 * short roll ends on is measured by <FamilySwitcher>.
 */
import { useState, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { outweighs, readCss, ruleFor, rulesWith } from "../../test/css.js";
import { click, mount, one, withDom } from "../../test/dom.js";
import { DALIN_APPS } from "./apps.js";
import { FamilySwitcher } from "./family-switcher.js";
import { useWordmarkRoll, wordmarkRoll } from "./wordmark-roll.js";
import { Wordmark } from "./wordmark.js";

withDom();

const css = readCss("wordmark");
const tokens = readCss("tokens");
/** The sheet with its comments, to find which rule comes first. */
const before = (first: string, second: string) => css.indexOf(first) > -1 && css.indexOf(first) < css.indexOf(second);

function render(node: React.ReactElement): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(node);
  return host.firstElementChild as HTMLElement;
}

describe("<Wordmark rollOut>", () => {
  it("plays the full roll for true, as every version before 0.19 did, and for \"full\"", () => {
    expect(render(<Wordmark app="mail" rollOut />).getAttribute("data-roll")).toBe("full");
    expect(render(<Wordmark app="mail" rollOut="full" />).getAttribute("data-roll")).toBe("full");
  });

  it("plays the short roll when asked", () => {
    expect(render(<Wordmark app="mail" rollOut="short" />).getAttribute("data-roll")).toBe("short");
  });

  it("rolls nothing folded, or with no roll asked for", () => {
    expect(render(<Wordmark app="mail" folded rollOut="short" />).hasAttribute("data-roll")).toBe(false);
    expect(render(<Wordmark app="mail" folded rollOut />).hasAttribute("data-roll")).toBe(false);
    expect(render(<Wordmark app="mail" rollOut={false} />).hasAttribute("data-roll")).toBe(false);
    expect(render(<Wordmark app="mail" />).hasAttribute("data-roll")).toBe(false);
  });

  it("names its app for the sheet, which holds each name's width", () => {
    for (const app of DALIN_APPS) expect(render(<Wordmark app={app.id} />).getAttribute("data-app")).toBe(app.id);
  });
});

describe("wordmarkRoll", () => {
  it("is the full roll until the sidebar has folded once, and the short one after", () => {
    expect(wordmarkRoll(false)).toBe("full");
    expect(wordmarkRoll(true)).toBe("short");
  });
});

describe("useWordmarkRoll", () => {
  const rolls: string[] = [];
  afterEach(() => {
    rolls.length = 0;
  });
  function Shell({ startFolded = false }: { startFolded?: boolean }): ReactNode {
    const [folded, setFolded] = useState(startFolded);
    const roll = useWordmarkRoll(!folded);
    rolls.push(`${folded ? "folded" : "shown"}:${roll}`);
    return (
      <>
        <button type="button" className="fold" onClick={() => setFolded((was) => !was)}>
          Fold
        </button>
        <Wordmark app="mail" folded={folded} rollOut={roll} />
      </>
    );
  }
  const mark = () => one(".dl-wordmark")!;

  it("plays the full roll at launch", async () => {
    await mount(<Shell />);
    expect(mark().getAttribute("data-roll")).toBe("full");
  });

  it("plays the short roll on every unfold after a fold", async () => {
    await mount(<Shell />);
    await click(one(".fold"));
    expect(mark().hasAttribute("data-roll")).toBe(false);
    expect(mark().hasAttribute("data-folded")).toBe(true);
    await click(one(".fold"));
    expect(mark().getAttribute("data-roll")).toBe("short");
    await click(one(".fold"));
    await click(one(".fold"));
    expect(mark().getAttribute("data-roll")).toBe("short");
  });

  it("never draws the full roll on the render that unfolds", async () => {
    await mount(<Shell />);
    await click(one(".fold"));
    await click(one(".fold"));
    expect(rolls.filter((line) => line.startsWith("shown:")).slice(1)).not.toContain("shown:full");
    expect(rolls).not.toContain("folded:full");
  });

  it("plays the short roll on the first unfold of a sidebar that launched folded", async () => {
    await mount(<Shell startFolded />);
    expect(mark().hasAttribute("data-roll")).toBe(false);
    await click(one(".fold"));
    expect(mark().getAttribute("data-roll")).toBe("short");
  });

  it("keeps the full roll through a re-render that folds nothing", async () => {
    await mount(<Shell />);
    await mount(<Shell />);
    expect(mark().getAttribute("data-roll")).toBe("full");
  });
});

describe("wordmark.css, the short roll", () => {
  const rest = ruleFor(css, '.dl-wordmark[data-roll="short"] .dl-wordmark-rest');
  const name = ruleFor(css, '.dl-wordmark[data-roll="short"] .dl-wordmark-product-wrap');

  it("rolls alin out in 360ms and the name in 300ms after 120ms, on the kit's curve", () => {
    expect(rest).toContain("animation: dl-wordmark-rest-short var(--dl-t-roll, 360ms) var(--dl-ease, cubic-bezier(0.2, 0.8, 0.2, 1)) backwards");
    expect(name).toContain(
      "animation: dl-wordmark-product-short var(--dl-t-roll-name, 300ms) var(--dl-ease, cubic-bezier(0.2, 0.8, 0.2, 1)) 120ms backwards",
    );
  });

  it("takes both lengths from tokens", () => {
    const root = ruleFor(tokens, ":where(:root)");
    expect(root).toContain("--dl-t-roll: 360ms");
    expect(root).toContain("--dl-t-roll-name: 300ms");
  });

  it("fills backwards only, so nothing of the roll is held once it has played", () => {
    expect(rest).not.toMatch(/\b(both|forwards|infinite)\b/);
    expect(name).not.toMatch(/\b(both|forwards|infinite)\b/);
  });

  it("comes after the full roll's rules, which name every roll, and weighs the same", () => {
    expect(before('.dl-wordmark[data-roll] .dl-wordmark-rest {', '.dl-wordmark[data-roll="short"] .dl-wordmark-rest {')).toBe(true);
    expect(outweighs('.dl-wordmark[data-roll] .dl-wordmark-rest', '.dl-wordmark[data-roll="short"] .dl-wordmark-rest')).toBe(false);
    expect(outweighs('.dl-wordmark[data-roll="short"] .dl-wordmark-rest', '.dl-wordmark[data-roll] .dl-wordmark-rest')).toBe(false);
  });

  it("leaves the full roll as it was", () => {
    expect(ruleFor(css, ".dl-wordmark[data-roll] .dl-wordmark-rest")).toContain("dl-wordmark-rest 1.1s");
    expect(ruleFor(css, ".dl-wordmark[data-roll] .dl-wordmark-product-wrap")).toMatch(/dl-wordmark-product 0\.95s .* 0\.5s both/);
  });

  it("starts each word at no width and ends it on the word's own, measured or the sheet's figure", () => {
    expect(css).toMatch(
      /@keyframes dl-wordmark-rest-short\s*\{\s*from\s*\{\s*max-width: 0;\s*\}\s*to\s*\{\s*max-width: var\(--dl-wordmark-rest-w, 2\.9ch\);\s*\}\s*\}/,
    );
    expect(css).toMatch(
      /@keyframes dl-wordmark-product-short\s*\{\s*from\s*\{\s*max-width: 0;\s*\}\s*to\s*\{\s*max-width: var\(--dl-wordmark-name-w, var\(--dl-wordmark-name-ch, 10ch\)\);\s*\}\s*\}/,
    );
  });

  it("holds a width for each app's name, a little over the word", () => {
    expect(
      [...DALIN_APPS.map((app) => app.id), "mixing"].map(
        (id) => /--dl-wordmark-name-ch: ([\d.]+)ch/.exec(ruleFor(css, `.dl-wordmark[data-app="${id}"]`))?.[1],
      ),
    ).toEqual(["4.5", "7.9", "5.1", "5", "6.3"]);
  });

  it("is stilled by the rules that still the full roll: the motion switch and the system's setting", () => {
    const still = 'html[data-dl-motion="reduce"] .dl-wordmark[data-roll] :is(.dl-wordmark-rest, .dl-wordmark-product-wrap)';
    expect(ruleFor(css, still)).toContain("animation: none");
    for (const part of [".dl-wordmark-rest", ".dl-wordmark-product-wrap"]) {
      expect(outweighs(still, `.dl-wordmark[data-roll="short"] ${part}`)).toBe(true);
    }
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*html:not\(\[data-dl-motion="full"\]\) \.dl-wordmark\[data-roll\] :is\(\.dl-wordmark-rest, \.dl-wordmark-product-wrap\)\s*\{\s*animation: none;/,
    );
  });

  it("plays from the keyboard too, the one exception to the family's rule: no rule reads data-input", () => {
    expect(css).not.toContain("data-input");
  });

  it("runs nothing at rest: every animation in the sheet hangs on data-roll", () => {
    const animated = rulesWith(css, "").filter(([, body]) => /animation:(?! none)/.test(body));
    expect(animated.length).toBe(4);
    for (const [selector] of animated) expect(selector).toContain("[data-roll");
  });
});

describe("<FamilySwitcher>, the width a short roll ends on", () => {
  /** jsdom lays nothing out, so the two words are given the widths a browser found for mail at 32px. */
  const widths = (rest: number, name: number) => {
    const real = Object.getOwnPropertyDescriptor(Element.prototype, "scrollWidth")!;
    Object.defineProperty(Element.prototype, "scrollWidth", {
      configurable: true,
      get(this: Element) {
        if (this.matches(".dl-wordmark-rest")) return rest;
        if (this.matches(".dl-wordmark-product-wrap")) return name;
        return 0;
      },
    });
    return () => Object.defineProperty(Element.prototype, "scrollWidth", real);
  };
  const vars = () => {
    const style = one(".dl-wordmark")!.style;
    return [style.getPropertyValue("--dl-wordmark-rest-w"), style.getPropertyValue("--dl-wordmark-name-w")];
  };

  it("writes each word's width on the wordmark, one pixel over, before the roll paints", async () => {
    const restore = widths(45, 69);
    try {
      await mount(<FamilySwitcher app="mail" size={32} rollOut="short" />);
      expect(vars()).toEqual(["46px", "70px"]);
    } finally {
      restore();
    }
  });

  it("measures for the full roll too, which an unfold may follow", async () => {
    const restore = widths(45, 69);
    try {
      await mount(<FamilySwitcher app="mail" size={32} rollOut />);
      expect(vars()).toEqual(["46px", "70px"]);
    } finally {
      restore();
    }
  });

  it("writes nothing where nothing rolls", async () => {
    const restore = widths(45, 69);
    try {
      await mount(<FamilySwitcher app="mail" size={32} />);
      expect(vars()).toEqual(["", ""]);
    } finally {
      restore();
    }
  });

  it("leaves the sheet's figure in charge where there is no layout to measure", async () => {
    const restore = widths(0, 0);
    try {
      await mount(<FamilySwitcher app="mail" size={32} rollOut="short" />);
      expect(vars()).toEqual(["", ""]);
    } finally {
      restore();
    }
  });

  it("measures again when the size changes", async () => {
    let restore = widths(45, 69);
    try {
      await mount(<FamilySwitcher app="mail" size={32} rollOut="short" />);
      restore();
      restore = widths(26, 39);
      await mount(<FamilySwitcher app="mail" size={18} rollOut="short" />);
      expect(vars()).toEqual(["27px", "40px"]);
    } finally {
      restore();
    }
  });
});
