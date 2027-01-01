import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import * as kit from "../src/index.js";
import * as helpers from "../src/helpers/index.js";
import * as components from "../src/components/index.js";
const sheets = ["find-bar", "selection-toolbar", "context-chip", "table-copy", "settings-extras", "shared-tooltip", "saved-views"];
const read = (name: string) => readFileSync(`css/${name}.css`, "utf8");
describe("0.32 package surface", () => {
  it("exports helpers through both root and helpers without importing Base UI", () => {
    for (const name of [
      "useOrderWhileOpen",
      "keepOrder",
      "createShiftGuard",
      "createSidebarShiftGuard",
      "useShiftGuard",
      "createResizeDrag",
      "useResizeDrag",
      "useResizableWidth",
      "observeVisibleAnimation",
      "useRelativeTimeState",
      "useNowMinute",
      "useNowSecond",
      "createLiveRegion",
      "useLiveRegion",
      "useDelayedStatus",
      "useIntentTarget",
      "useModalLifecycle",
      "resolveToolbarLayout",
      "PreviewSession",
      "isPointInSafePolygon",
      "trackSafePolygon",
    ] as const)
      expect(kit[name]).toBe(helpers[name]);
    expect("SharedTooltip" in kit).toBe(false);
  });
  it("exports all visible primitives and overlay parts from components", () => {
    for (const name of [
      "ClosingPositioner",
      "renderClosingPositioner",
      "RetainedWhileClosed",
      "ignoreHeldEscape",
      "OpenPopupRegistration",
      "closeOpenPopups",
      "SharedTooltipProvider",
      "SharedTooltip",
      "SharedTooltipTrigger",
      "TooltipScrollDismissArea",
      "MiddleTruncate",
      "splitMiddle",
      "splitExtension",
      "MenuSearchInput",
      "FindBar",
      "SavedViewsMenu",
      "SelectionToolbar",
      "ContextChip",
      "TableCopyMenu",
      "tableRows",
      "tableToMarkdown",
      "tableToCsv",
      "tableToHtml",
      "tableToPng",
      "SaveMark",
      "FoldedSettingsSection",
      "ListRowLayout",
    ] as const)
      expect(typeof components[name]).toBe("function");
  });
  it("publishes every new stylesheet inside one dalin layer", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    // 0.32 or later: a later release keeps what 0.32 published.
    expect(Number(pkg.version.split(".")[1])).toBeGreaterThanOrEqual(32);
    for (const sheet of sheets) {
      expect(pkg.exports[`./${sheet}.css`]).toBe(`./css/${sheet}.css`);
      const css = read(sheet).trim();
      expect(css.startsWith("@layer dalin {")).toBe(true);
      expect(css.match(/@layer/g)).toHaveLength(1);
      expect(css.endsWith("}")).toBe(true);
    }
  });
  it("registers layout properties without inheriting them or touching opacity", () => {
    expect(read("base")).toMatch(/@property --dl-resizable-width\s*\{[^}]*inherits: false;/);
    const css = read("scroll-area");
    for (const side of ["x-start", "x-end", "y-start", "y-end"])
      expect(css).toMatch(new RegExp(`@property --scroll-area-overflow-${side}\\s*\\{[^}]*inherits: false;`));
    expect(css).not.toMatch(/@property [^{]*opacity/);
  });
  it("preserves Settings surfaces and uses bare controls, semantic tint, and tabular counters", () => {
    expect(read("settings-extras")).not.toMatch(/\.dl-(?:settings|st-card|settings-card)[^{]*\{/);
    expect(read("find-bar")).toContain("font-variant-numeric: tabular-nums");
    expect(read("find-bar")).toContain("var(--dl-danger-text)");
    expect(read("context-chip")).toContain('[data-kind="pdf"] .dl-context-chip-icon');
    for (const sheet of ["find-bar", "selection-toolbar", "context-chip", "table-copy"])
      expect(read(sheet)).not.toMatch(/:hover[^{}]*\{[^}]*background:/);
  });
  it("dresses the find bar, the selection toolbar and the table copy menu in the family's overlay glass", () => {
    // The same four tokens the menus and tooltips wear, so a change to the glass reaches every surface.
    const glass = (css: string, selector: string) => {
      const rule = css.slice(css.indexOf(`${selector} {`));
      const body = rule.slice(0, rule.indexOf("}"));
      expect(body).toMatch(/background: var\(--dl-overlay[,)]/);
      expect(body).toMatch(/backdrop-filter: var\(--dl-overlay-blur[\s\S]*var\(--dl-overlay-level/);
      expect(body).toMatch(/border: 1px solid var\(--dl-overlay-edge/);
      expect(body).toMatch(/box-shadow: var\(--dl-overlay-shadow/);
    };
    glass(read("find-bar"), ".dl-find-bar");
    glass(read("selection-toolbar"), ".dl-selection-toolbar");
    glass(read("shared-tooltip"), ".dl-tooltip");
    glass(read("menu"), ".dl-popover");
    // The table copy menu is the kit's own Menu, not a hand-built list.
    const source = readFileSync("src/components/table-copy-menu.tsx", "utf8");
    expect(source).toContain("<MenuContent");
    expect(read("table-copy")).not.toMatch(/background: (?!none)/);
  });
});
