"use client";
import { Children, isValidElement, useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { cx } from "./cx.js";
import { CheckGlyph, ChevronRightGlyph } from "./icons.js";
export type SaveMarkProps = { status: "idle" | "saving" | "saved" | "error"; saveId?: unknown; onRetry?: () => void; className?: string };
export function SaveMark({ status, saveId, onRetry, className }: SaveMarkProps) {
  const [phase, setPhase] = useState<"idle" | "saving" | "saved" | "error" | "fade">("idle");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let end: ReturnType<typeof setTimeout> | undefined;
    if (status === "saving") {
      setPhase("idle");
      timer = setTimeout(() => setPhase("saving"), 400);
    } else if (status === "saved") {
      setPhase("saved");
      timer = setTimeout(() => setPhase("fade"), 2000);
      end = setTimeout(() => setPhase("idle"), 2200);
    } else setPhase(status);
    return () => {
      clearTimeout(timer);
      clearTimeout(end);
    };
  }, [status, saveId]);
  return (
    <span className={cx("dl-save-mark", className)}>
      <span className="dl-save-mark-content" data-phase={phase} aria-live="polite" aria-atomic="true">
        {phase === "saving" ? (
          "Saving…"
        ) : phase === "saved" || phase === "fade" ? (
          <>
            <CheckGlyph />
            Saved
          </>
        ) : phase === "error" ? (
          <>
            Not saved
            {onRetry ? (
              <button type="button" onClick={onRetry}>
                Try again
              </button>
            ) : null}
          </>
        ) : null}
      </span>
    </span>
  );
}
function plainText(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) =>
      typeof child === "string" || typeof child === "number"
        ? String(child)
        : isValidElement<{ children?: ReactNode }>(child)
          ? plainText(child.props.children)
          : "",
    )
    .join(" ");
}
export type FoldedSettingsSectionProps = Omit<ComponentProps<"section">, "title" | "onChange"> & {
  title: ReactNode;
  query?: string;
  searchText?: string;
  searchMatches?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};
export function FoldedSettingsSection({
  title,
  query = "",
  searchText,
  searchMatches,
  defaultOpen = false,
  open,
  onOpenChange,
  children,
  className,
  ...props
}: FoldedSettingsSectionProps) {
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const id = useId();
  const asked = query.trim().toLocaleLowerCase();
  const matches = searchMatches ?? `${plainText(title)} ${searchText ?? plainText(children)}`.toLocaleLowerCase().includes(asked);
  const expanded = (open ?? ownOpen) || (!!asked && matches);
  return (
    <section {...props} hidden={props.hidden || (!!asked && !matches)} className={cx("dl-folded-settings", className)}>
      <button
        className="dl-folded-settings-trigger"
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => {
          const next = !expanded;
          setOwnOpen(next);
          onOpenChange?.(next);
        }}
      >
        <ChevronRightGlyph />
        {title}
      </button>
      <div id={id} hidden={!expanded}>
        {children}
      </div>
    </section>
  );
}
export type ListRowLayoutProps = ComponentProps<"div"> & { label: ReactNode; value?: ReactNode; action?: ReactNode };
export function ListRowLayout({ label, value, action, className, children, ...props }: ListRowLayoutProps) {
  return (
    <div {...props} className={cx("dl-adaptive-row", className)}>
      <div className="dl-adaptive-row-inner">
        <div className="dl-adaptive-row-label">{label}</div>
        {value !== undefined ? <div className="dl-adaptive-row-value">{value}</div> : null}
        {action ? <div className="dl-adaptive-row-action">{action}</div> : null}
        {children}
      </div>
    </div>
  );
}
