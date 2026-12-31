import { forwardRef, useEffect, useRef, type CSSProperties } from "react";
import { observeVisibleAnimation } from "./visible-animation.js";

/**
 * The strip pull to sync opens (`createPullToSync`), and any other pull a
 * list has (mail's "Pull up to load older mail"): a wheel and a line of words,
 * height 0 at rest. `pull.css` draws it. The gesture writes its height, words
 * and wheel straight to the DOM, so React renders it once.
 *
 * `closeMs` is how long it takes to close: PULL_CLOSE_MS for pull to sync,
 * 200ms by default. A pull that runs its own wheel sets `data-spinning` on the
 * strip to turn it in CSS.
 */
export const PullStrip = forwardRef<HTMLDivElement, { label: string; closeMs?: number; className?: string; paper?: "mail" | "notes" }>(
  function PullStrip({ label, closeMs, className, paper }, ref) {
    const icon = useRef<HTMLSpanElement>(null);
    useEffect(() => {
      if (icon.current) return observeVisibleAnimation(icon.current);
    }, []);
    return (
      <div
        ref={ref}
        className={className ? `dl-pull ${className}` : "dl-pull"}
        data-animate="false"
        data-ready="false"
        data-spinning="false"
        aria-live="polite"
        style={{ "--dl-pull-ms": `${closeMs ?? 200}ms` } as CSSProperties}
      >
        <span ref={icon} data-pull-icon className="dl-pull-icon">
          {paper ? (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" aria-hidden>
              <rect x="1" y="6" width="14" height="9" rx="1.5" />
              <g data-pull-sheet="" stroke="var(--dl-accent-text, var(--dl-accent))">
                <rect x="3" y="1" width="10" height="9" rx="1" fill="var(--dl-pull-bg, #151515)" />
                <path d="M5 4h6M5 6.5h4" />
              </g>
              <path fill="var(--dl-pull-bg, #151515)" d={paper === "mail"
                ? "M1 6l7 5 7-5v8a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z"
                : "M1 8h10l4 4v2a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1ZM11 8v4h4"} />
            </svg>
          ) : (
            /* Lucide's refresh-cw, drawn here so the kit needs no icon package. */
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
              <path d="M21 3v5h-5" />
              <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
              <path d="M8 16H3v5" />
            </svg>
          )}
          <svg className="dl-pull-check" viewBox="0 0 16 16" fill="none" stroke="#66d597" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 8l4 4 8-9" />
          </svg>
        </span>
        <span data-pull-label>{label}</span>
      </div>
    );
  },
);
