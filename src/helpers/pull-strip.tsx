import { forwardRef, type CSSProperties } from "react";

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
export const PullStrip = forwardRef<HTMLDivElement, { label: string; closeMs?: number; className?: string }>(
  function PullStrip({ label, closeMs, className }, ref) {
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
        <span data-pull-icon className="dl-pull-icon">
          {/* Lucide's refresh-cw, drawn here so the kit needs no icon package. */}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
            <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
            <path d="M8 16H3v5" />
          </svg>
        </span>
        <span data-pull-label>{label}</span>
      </div>
    );
  },
);
