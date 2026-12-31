export type ToolbarMode = "label" | "icon" | "overflow";
export type ToolbarLayoutItem = { id: string; labelWidth: number; iconWidth: number; priority?: number; required?: boolean };
export type ToolbarLayoutOptions = {
  gap?: number;
  overflowWidth?: number;
  hysteresis?: number;
  previous?: ReadonlyMap<string, ToolbarMode>;
};
export function resolveToolbarLayout(
  items: readonly ToolbarLayoutItem[],
  availableWidth: number,
  options: ToolbarLayoutOptions = {},
): Map<string, ToolbarMode> {
  const { gap = 4, overflowWidth = 28, hysteresis = 8, previous } = options;
  const layout = new Map<string, ToolbarMode>(items.map((item) => [item.id, "label"]));
  const width = (map: ReadonlyMap<string, ToolbarMode>) => {
    const visible = items.filter((item) => map.get(item.id) !== "overflow");
    const overflow = visible.length !== items.length;
    return (
      visible.reduce((sum, item) => sum + (map.get(item.id) === "label" ? item.labelWidth : item.iconWidth), 0) +
      (overflow ? overflowWidth : 0) +
      Math.max(0, visible.length + Number(overflow) - 1) * gap
    );
  };
  const order = [...items].sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  for (const mode of ["icon", "overflow"] as const) {
    for (const item of order) {
      if (width(layout) <= availableWidth) break;
      if (mode === "overflow" && item.required) continue;
      layout.set(item.id, mode);
    }
  }
  if (previous && items.every((item) => previous.has(item.id)) && width(previous) <= availableWidth) {
    const promoted = items.some((item) => {
      const rank = { label: 0, icon: 1, overflow: 2 };
      return rank[layout.get(item.id)!] < rank[previous.get(item.id)!];
    });
    if (promoted && width(layout) + hysteresis > availableWidth) return new Map(items.map((item) => [item.id, previous.get(item.id)!]));
  }
  return layout;
}
