"use client";
/**
 * Settings search for a Settings rail, and the folded group a jump opens
 * (0.40), from T3 Code's settingsLayout and FoldedSettingsSection. Typing
 * swaps the rail for the matching settings, each with its page under it.
 * A pick clears the field and hands the setting to the app, which switches
 * page and calls `revealSetting`.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { revealSetting, searchSettings, SETTINGS_FOLD_OPEN_EVENT, type SettingsEntry } from "../helpers/settings-search.js";
import { CloseGlyph, SearchGlyph } from "./icons.js";

/**
 * The rail with a Search settings field on top. While the field holds
 * words, the rail's own rows give way to results. Up and Down move through
 * them and Enter picks one; Escape clears the field first.
 *
 * `onPick` switches to the setting's page. The jump runs after it, unless
 * `onPick` returns false.
 */
export function SettingsRailSearch({
  entries,
  onPick,
  children,
  placeholder = "Search settings",
}: {
  entries: readonly SettingsEntry[];
  onPick: (entry: SettingsEntry) => void | boolean;
  children: ReactNode;
  placeholder?: string;
}): ReactNode {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const field = useRef<HTMLInputElement | null>(null);
  const list = useId();
  const results = useMemo(() => searchSettings(query, entries), [query, entries]);
  const searching = query.trim() !== "";
  const current = Math.min(active, Math.max(0, results.length - 1));

  const pick = (entry: SettingsEntry) => {
    setQuery("");
    setActive(0);
    if (onPick(entry) !== false) void revealSetting(entry);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" && query) {
      event.preventDefault();
      event.stopPropagation();
      setQuery("");
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.length) {
      event.preventDefault();
      setActive((current + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    } else if (event.key === "Enter" && results[current]) {
      event.preventDefault();
      pick(results[current]!);
    }
  };

  return (
    <div className="dl-settings-search">
      <div className="dl-settings-search-field">
        <SearchGlyph className="dl-settings-search-icon" aria-hidden="true" />
        <input
          ref={field}
          type="search"
          value={query}
          placeholder={placeholder}
          aria-label={placeholder}
          role="combobox"
          aria-expanded={searching}
          aria-controls={list}
          aria-activedescendant={searching && results.length ? `${list}-${current}` : undefined}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {query ? (
          <button
            type="button"
            className="dl-settings-search-clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              field.current?.focus();
            }}
          >
            <CloseGlyph aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {searching ? (
        <div id={list} className="dl-settings-results" role="listbox" aria-label="Matching settings">
          {results.length ? (
            results.map((entry, i) => (
              <button
                key={entry.id}
                id={`${list}-${i}`}
                type="button"
                role="option"
                aria-selected={i === current}
                tabIndex={-1}
                className="dl-settings-result"
                onPointerMove={() => setActive(i)}
                onClick={() => pick(entry)}
              >
                <span className="dl-settings-result-title">{entry.title}</span>
                <span className="dl-settings-result-page">{entry.pageLabel}</span>
              </button>
            ))
          ) : (
            <p className="dl-settings-results-empty">No setting matches “{query.trim()}”</p>
          )}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

/**
 * A folded group of settings: a header with a chevron, the summary while
 * folded, and the rows once open. A jump to a row inside opens it first.
 * An app with a fold of its own listens for `SETTINGS_FOLD_OPEN_EVENT` on
 * an element marked `data-settings-fold`.
 */
export function SettingsFold({
  id,
  title,
  summary,
  control,
  children,
  defaultOpen = false,
}: {
  id: string;
  title: ReactNode;
  summary?: ReactNode;
  /** Something on the header's right, such as the group's own switch. */
  control?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
}): ReactNode {
  const [open, setOpen] = useState(defaultOpen);
  const root = useRef<HTMLDivElement | null>(null);
  const body = useId();
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onOpen = () => setOpen(true);
    el.addEventListener(SETTINGS_FOLD_OPEN_EVENT, onOpen);
    return () => el.removeEventListener(SETTINGS_FOLD_OPEN_EVENT, onOpen);
  }, []);
  return (
    <div ref={root} className="dl-settings-fold" data-settings-fold={id} data-open={open ? "" : undefined}>
      <div className="dl-settings-fold-head">
        <button type="button" className="dl-settings-fold-toggle" aria-expanded={open} aria-controls={body} onClick={() => setOpen((o) => !o)}>
          <svg className="dl-settings-fold-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
          <span className="dl-settings-fold-text">
            <span className="dl-settings-fold-title">{title}</span>
            {!open && summary ? <small className="dl-settings-fold-summary">{summary}</small> : null}
          </span>
        </button>
        {control}
      </div>
      {open ? (
        <div id={body} className="dl-settings-fold-body">
          {children}
        </div>
      ) : null}
    </div>
  );
}
