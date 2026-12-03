import type { CSSProperties, ReactNode } from "react";
import { cx } from "./cx.js";

/** What a dot means: something unread, in the app's accent, or something that has stopped, in amber. */
export type DotTone = "unread" | "stopped";

export type DotProps = {
  /** The meaning, which picks the colour. `"unread"` by default. */
  tone?: DotTone;
  /**
   * Another meaning's colour, in place of the tone's: a mailbox's own
   * colour, Archive's red. Any CSS colour.
   */
  color?: string;
  /**
   * Puts the dot at the top right corner of the glyph it marks: 2px above
   * the glyph's box and 3px beyond it. The glyph and the dot share a parent
   * with the class `dl-dot-host`. Left out, the dot sits in the row's flow.
   */
  corner?: boolean;
  /**
   * What the dot says, for a screen reader. Leave it out where the control
   * the dot stands on already says the state in its own name, which is the
   * usual case: the dot is then hidden from a screen reader.
   */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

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
export function Dot({ tone = "unread", color, corner = false, label, className, style }: DotProps): ReactNode {
  const css: CSSProperties & Record<`--${string}`, string> = { ...style };
  if (color) css["--dl-dot-c"] = color;
  return (
    <span
      data-slot="dot"
      data-tone={tone}
      data-corner={corner ? "" : undefined}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cx("dl-dot", className)}
      style={css}
    />
  );
}
