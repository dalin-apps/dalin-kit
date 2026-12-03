import { jsx as _jsx } from "react/jsx-runtime";
import { cx } from "./cx.js";
/**
 * The family's dot: the one mark for something unread or something that
 * has stopped. One size (7px), one colour to a meaning and one place on a
 * glyph, in all four apps. It has no ring unless the row names the surface
 * under it in `--dl-dot-ring`, so it never wears a halo on a row that
 * changed colour. Nothing in it moves. `dot.css` styles it.
 *
 *   <Dot />
 *   <span className="dl-dot-host"><RefreshIcon /><Dot tone="stopped" corner /></span>
 */
export function Dot({ tone = "unread", color, corner = false, label, className, style }) {
    const css = { ...style };
    if (color)
        css["--dl-dot-c"] = color;
    return (_jsx("span", { "data-slot": "dot", "data-tone": tone, "data-corner": corner ? "" : undefined, role: label ? "img" : undefined, "aria-label": label, "aria-hidden": label ? undefined : true, className: cx("dl-dot", className), style: css }));
}
//# sourceMappingURL=dot.js.map