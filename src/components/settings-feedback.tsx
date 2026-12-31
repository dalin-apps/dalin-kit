"use client";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  Children,
  isValidElement,
  useEffect,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { cx } from "./cx.js";
import { CheckGlyph, ChevronRightGlyph } from "./icons.js";
export type SaveMarkProps = {
  status: "idle" | "saving" | "saved" | "error";
  saveId?: unknown;
  onRetry?: () => void;
  className?: string;
};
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
const SettingsQuery = createContext("");

export function SettingsFilter({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const [empty, setEmpty] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const term = query.trim().toLocaleLowerCase();
  useLayoutEffect(() => {
    const panel = root.current;
    if (!panel || !term) {
      setEmpty(false);
      return;
    }
    const update = () => {
      const sections = panel.querySelectorAll<HTMLElement>(".st-group-wrap, .dl-folded-settings");
      let found = false;
      for (const section of sections) {
        if (section.parentElement?.closest(".dl-folded-settings")) continue;
        const folded = section.classList.contains("dl-folded-settings");
        const matches = folded ? !section.hidden : section.textContent?.toLocaleLowerCase().includes(term);
        section.toggleAttribute("data-dl-filtered", !matches);
        if (matches) found = true;
      }
      setEmpty(!found);
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(panel, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden"],
    });
    return () => {
      observer.disconnect();
      panel.querySelectorAll("[data-dl-filtered]").forEach((el) => el.removeAttribute("data-dl-filtered"));
    };
  }, [term]);
  return (
    <SettingsQuery.Provider value={term}>
      <div className="dl-filter-scope" ref={root}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          placeholder="Filter settings"
          aria-label="Filter settings"
        />
        {empty && <p role="status">No matching settings</p>}
        {children}
      </div>
    </SettingsQuery.Provider>
  );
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
  const inherited = useContext(SettingsQuery);
  const asked = query.trim().toLocaleLowerCase() || inherited;
  const content = useRef<HTMLDivElement>(null);
  const [bodyText, setBodyText] = useState("");
  useLayoutEffect(() => {
    if (asked) setBodyText(content.current?.textContent ?? "");
  }, [asked, children]);
  const matches =
    searchMatches ??
    `${plainText(title)} ${searchText ?? plainText(children)} ${bodyText}`.toLocaleLowerCase().includes(asked);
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
      <div ref={content} id={id} hidden={!expanded}>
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
