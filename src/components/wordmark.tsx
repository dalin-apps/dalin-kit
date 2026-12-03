import type { CSSProperties, ReactNode } from "react";
import { dalinApp, type DalinApp } from "./apps.js";

/** Which roll a wordmark plays: the launch's full one, or the short one of every later unfold. */
export type WordmarkRoll = "full" | "short";

export type WordmarkProps = {
  /** Which app's wordmark: the word in italic after the period. */
  app: DalinApp;
  /**
   * The size of the type: a number of px, or any CSS length. Left out, the
   * wordmark is set at the font size around it. The desktop sidebar and the
   * phone's home title both use 32.
   */
  size?: number | string;
  /**
   * The colour of the period. Left out, it is the accent of the app the
   * wordmark is drawn in (`--dl-accent`), which is right for an app's own
   * wordmark. `"own"` is the named app's accent whatever app draws it, for a
   * list of the family's apps. Any other value is used as the colour.
   */
  accent?: "own" | (string & {});
  /**
   * Shows "d." alone, with "alin" and the app's name rolled up behind it:
   * the wordmark of a folded sidebar. The box is the folded width.
   */
  folded?: boolean;
  /**
   * Rolls "alin" and the app's name out from behind "d." as it mounts or
   * unfolds. `true` or `"full"` is mail's sidebar animation, the launch's
   * greeting: 1.1s, then the name half a second behind over 0.95s.
   * `"short"` is every unfold after it: 360ms, then the name 120ms behind
   * over 300ms (drive's pick M09, in the kit from 0.19). `useWordmarkRoll`
   * says which of the two a sidebar plays.
   *
   * A wordmark that stays mounted rolls each time `folded` turns off. One
   * that mounts as its sidebar unfolds rolls as it mounts. Nothing rolls
   * under reduced motion: the app's own switch where the `<Toaster>` was
   * told of it, the system's setting otherwise.
   */
  rollOut?: boolean | WordmarkRoll;
  /** Extra classes, beside `dl-wordmark`. */
  className?: string;
  style?: CSSProperties;
};

/**
 * The family's wordmark: "dalin" in Georgia, the period in the app's accent,
 * and the app's name in italic, as each app's sidebar drew it by hand. One
 * image to a screen reader, named "dalin. mail".
 *
 * It is drawn at the size the app sets and carries no layout of its own: no
 * height, no padding, no margin. The sidebar's header and the phone's title
 * row place it. `wordmark.css` styles it.
 */
export function Wordmark({ app, size, accent, folded = false, rollOut = false, className, style }: WordmarkProps): ReactNode {
  const info = dalinApp(app);
  const dot = accent === "own" ? info.accent : accent;
  const css: CSSProperties & Record<`--${string}`, string> = { ...style };
  if (size !== undefined) css.fontSize = typeof size === "number" ? `${size}px` : size;
  if (dot) css["--dl-wordmark-dot"] = dot;
  return (
    <span
      role="img"
      aria-label={`dalin. ${info.name}`}
      data-slot="wordmark"
      data-app={app}
      data-folded={folded ? "" : undefined}
      data-roll={rollOut && !folded ? (rollOut === "short" ? "short" : "full") : undefined}
      className={className ? `dl-wordmark ${className}` : "dl-wordmark"}
      style={css}
    >
      <span aria-hidden="true">d</span>
      <span aria-hidden="true" className="dl-wordmark-rest">
        alin
      </span>
      <span aria-hidden="true" className="dl-wordmark-dot">
        .
      </span>
      <span aria-hidden="true" className="dl-wordmark-product-wrap">
        <span className="dl-wordmark-product">{info.name}</span>
      </span>
    </span>
  );
}
