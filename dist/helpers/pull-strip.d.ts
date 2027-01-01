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
export declare const PullStrip: import("react").ForwardRefExoticComponent<{
    label: string;
    closeMs?: number;
    className?: string;
    paper?: "mail" | "notes";
} & import("react").RefAttributes<HTMLDivElement>>;
//# sourceMappingURL=pull-strip.d.ts.map