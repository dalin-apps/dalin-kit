import type { CSSProperties, ReactNode } from "react";
import { cx } from "./cx.js";
import { fillLevel, fillPercent, fillWord, warnPoint, type FillLevel } from "../helpers/fill-level.js";

export type MeterProps = {
  /** How full, as a fraction from 0 to 1. Out of range is held to the nearest end, and no figure reads as empty. */
  share: number | null | undefined;
  /** The meter's name for a screen reader: "dalin space, used". */
  label: string;
  /** What it reads as when a percent says too little: "620 MB of 1 GB". */
  valueText?: string;
  /**
   * The fill's colour while nothing is wrong, for a meter that measures one
   * source: that source's own colour. Without it the fill is the app's
   * accent. The warning colours replace it from 80%.
   */
  color?: string;
  /** False for a meter where full is no warning: a cache that is meant to fill. */
  warns?: boolean;
  /**
   * Where amber starts for this place, as a fraction: drive lets each
   * source set its own. Without it, or with anything at or past red's 95%,
   * it is the family's 80% (`warnPoint`). The thin form's tick stands there.
   */
  warnAt?: number | null;
  /**
   * The thin meter: a 6px track, a tick where amber starts, and the percent
   * beside it in the fill's colour. It is the look picked for drive's
   * storage card. Without it the meter is the 6px bar of a settings row.
   */
  thin?: boolean;
  className?: string;
};

/** What a level of a meter that doesn't warn reads as: always fine. */
function levelOf(share: number, warns: boolean, warnAt: number): FillLevel {
  return warns ? fillLevel(share, { warnAt }) : "ok";
}

/** The tick's place, written only when it isn't the family's 80%, which
 *  data.css already puts it at. */
function tickStyle(warnAt: number): CSSProperties | undefined {
  return warnAt === warnPoint() ? undefined : { insetInlineStart: `${warnAt * 100}%` };
}

/**
 * How full something is, as one bar.
 *
 * The four apps each had a meter, and they had drifted: drive warned at 80%
 * and 95%, the other three went red at 90%, and drive's status bar never
 * changed colour at all. This is the one meter, on drive's thresholds
 * (`fillLevel`), with a name a screen reader can say.
 *
 * An empty place draws no fill. A place holding anything draws at least a
 * sliver, so "empty" and "nearly empty" never look the same.
 *
 * `data.css` styles it.
 */
export function Meter({ share, label, valueText, color, warns = true, warnAt, thin = false, className }: MeterProps): ReactNode {
  const held = typeof share === "number" && Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0;
  const percent = fillPercent(held);
  const point = warnPoint(warnAt);
  const level = levelOf(held, warns, point);
  const style = color ? ({ "--dl-meter-c": color } as CSSProperties) : undefined;
  return (
    <span
      data-slot="meter"
      className={cx("dl-meter", thin && "dl-meter--thin", className)}
      data-level={level === "ok" ? undefined : level}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={valueText ?? (held > 0 && held < 0.005 ? "under 1 percent" : `${percent} percent`)}
      aria-label={label}
      style={style}
    >
      <span className="dl-meter-track">
        {held > 0 ? <span className="dl-meter-fill" style={{ width: `${Math.max(1, held * 100)}%` }} /> : null}
        {thin && warns ? <span className="dl-meter-tick" style={tickStyle(point)} /> : null}
      </span>
      {thin ? (
        <span className="dl-meter-pct" aria-hidden="true">
          {held > 0 && held < 0.005 ? "<1%" : `${percent}%`}
        </span>
      ) : null}
    </span>
  );
}

export type MeterWordProps = {
  /** The same fraction its meter was given. */
  share: number | null | undefined;
  /** The same point its meter was given. */
  warnAt?: number | null;
  className?: string;
};

/**
 * The word beside a meter: "Nearly full" from 80% (or the meter's own
 * `warnAt`), "Full" from 95%, and nothing before that. It wears the
 * level's colour, lifted far enough to read as small text on a card.
 */
export function MeterWord({ share, warnAt, className }: MeterWordProps): ReactNode {
  const level = fillLevel(share, { warnAt });
  const word = fillWord(level);
  if (!word) return null;
  return (
    <span data-slot="meter-word" className={cx("dl-meter-word", className)} data-level={level}>
      {word}
    </span>
  );
}
