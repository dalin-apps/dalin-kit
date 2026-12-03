/**
 * @vitest-environment jsdom
 *
 * <Dot>, the family's one unread or state dot (0.19): what it renders, how
 * it is named, and the rules in dot.css that give it one size, one colour
 * to a meaning, one place on a glyph and no halo.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readCss, ruleFor, rulesWith } from "../../test/css.js";
import { Dot } from "./dot.js";

const css = readCss("dot");
const tokens = readCss("tokens");

function render(node: React.ReactElement): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(node);
  return host.firstElementChild as HTMLElement;
}

describe("<Dot>", () => {
  it("is one empty span, unread unless told otherwise", () => {
    const el = render(<Dot />);
    expect(el.tagName).toBe("SPAN");
    expect(el.className).toBe("dl-dot");
    expect(el.getAttribute("data-slot")).toBe("dot");
    expect(el.getAttribute("data-tone")).toBe("unread");
    expect(el.childNodes.length).toBe(0);
  });

  it("says the other meaning, stopped", () => {
    expect(render(<Dot tone="stopped" />).getAttribute("data-tone")).toBe("stopped");
  });

  it("sits in the row's flow unless it is put on a glyph's corner", () => {
    expect(render(<Dot />).hasAttribute("data-corner")).toBe(false);
    expect(render(<Dot corner />).hasAttribute("data-corner")).toBe(true);
    expect(render(<Dot corner={false} />).hasAttribute("data-corner")).toBe(false);
  });

  it("is hidden from a screen reader, since the control it marks says the state", () => {
    const el = render(<Dot tone="stopped" corner />);
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.hasAttribute("role")).toBe(false);
    expect(el.hasAttribute("aria-label")).toBe(false);
  });

  it("is an image with a name when it is the only thing that says the state", () => {
    const el = render(<Dot label="Unread" />);
    expect(el.getAttribute("role")).toBe("img");
    expect(el.getAttribute("aria-label")).toBe("Unread");
    expect(el.hasAttribute("aria-hidden")).toBe(false);
  });

  it("takes another meaning's colour, and sets none of its own otherwise", () => {
    expect(render(<Dot color="oklch(0.68 0.19 25)" />).style.getPropertyValue("--dl-dot-c")).toBe("oklch(0.68 0.19 25)");
    expect(render(<Dot />).getAttribute("style")).toBeNull();
    expect(render(<Dot tone="stopped" />).getAttribute("style")).toBeNull();
  });

  it("keeps the app's own classes and styles beside its own", () => {
    const el = render(<Dot className="ml-auto" style={{ marginLeft: 6 }} color="#fff" />);
    expect(el.className).toBe("dl-dot ml-auto");
    expect(el.style.marginLeft).toBe("6px");
    expect(el.style.getPropertyValue("--dl-dot-c")).toBe("#fff");
  });

  it("renders on the server: it is no client component", () => {
    expect(readFileSync("src/components/dot.tsx", "utf8")).not.toContain("use client");
    expect(renderToStaticMarkup(<Dot corner />)).toBe(
      '<span data-slot="dot" data-tone="unread" data-corner="" aria-hidden="true" class="dl-dot"></span>',
    );
  });
});

describe("dot.css", () => {
  const dot = ruleFor(css, ".dl-dot");
  const corner = ruleFor(css, ".dl-dot[data-corner]");

  it("is one size, round, from the token", () => {
    expect(dot).toContain("width: var(--dl-dot-size, 7px)");
    expect(dot).toContain("height: var(--dl-dot-size, 7px)");
    expect(dot).toContain("border-radius: 50%");
    expect(dot).toContain("flex: none");
    expect(/--dl-dot-size:\s*([^;]+);/.exec(tokens)?.[1]).toBe("7px");
  });

  it("sets no other size anywhere: a corner dot and a stopped dot are the same dot", () => {
    for (const [selector, body] of rulesWith(css, "")) {
      if (selector === ".dl-dot") continue;
      expect(body, selector).not.toMatch(/(^|;|\s)(width|height|min-width|min-height|scale|transform):/);
    }
  });

  it("is the app's accent for unread and amber for stopped, each through its token", () => {
    expect(dot).toContain("background: var(--dl-dot-c, var(--dl-dot-unread, var(--dl-accent, currentColor)))");
    expect(ruleFor(css, '.dl-dot[data-tone="stopped"]')).toContain("background: var(--dl-dot-c, var(--dl-dot-stopped, oklch(0.75 0.15 80)))");
  });

  it("has two meanings and no third", () => {
    expect(rulesWith(css, "data-tone").map(([selector]) => selector)).toEqual(['.dl-dot[data-tone="stopped"]']);
  });

  it("lets <Dot color> win over either tone", () => {
    for (const [, body] of rulesWith(css, "").filter(([, text]) => text.includes("background"))) {
      expect(body).toMatch(/background: var\(--dl-dot-c, /);
    }
  });

  it("stands on a glyph's top right corner by one rule: 2px above its box and 3px beyond it", () => {
    expect(corner).toContain("position: absolute");
    expect(corner).toContain("top: -2px");
    expect(corner).toContain("right: -3px");
    const host = ruleFor(css, ".dl-dot-host");
    expect(host).toContain("position: relative");
    expect(host).toContain("display: inline-flex");
    // The one offset: no other rule moves a dot.
    expect(rulesWith(css, "").filter(([, body]) => /(^|;|\s)(top|right|bottom|left|inset|translate|margin)[\w-]*:/.test(body)).length).toBe(1);
  });

  it("wears no ring unless the row names the surface under it, so it has no halo on a selected row", () => {
    expect(corner).toContain("box-shadow: 0 0 0 2px var(--dl-dot-ring, transparent)");
    expect(dot).not.toContain("box-shadow");
    expect(css).not.toMatch(/border(-color)?:/);
    // The ring's colour is the row's to give: the sheet names no surface.
    expect(css).not.toMatch(/--dl-(sidebar|bg|surface|pane)/);
  });

  it("takes no pointer: a press goes to the control it marks", () => {
    expect(dot).toContain("pointer-events: none");
  });

  it("never moves: no animation, no transition, no hover", () => {
    expect(css).not.toMatch(/animation|transition|@keyframes|:hover/);
  });

  it("is in the dalin layer, so a utility an app passes wins", () => {
    expect(css.trim().startsWith("@layer dalin {")).toBe(true);
  });
});

describe("package.json", () => {
  it("hands an app the sheet as @dalin/kit/dot.css", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { exports: Record<string, unknown> };
    expect(pkg.exports["./dot.css"]).toBe("./css/dot.css");
  });
});
