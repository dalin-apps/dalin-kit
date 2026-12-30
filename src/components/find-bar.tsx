"use client";
import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { cx } from "./cx.js";
import { CloseGlyph, ChevronLeftGlyph, ChevronRightGlyph } from "./icons.js";
export type FindBarProps = Omit<ComponentProps<"div">, "onChange"> & {
  query: string;
  onQueryChange: (query: string) => void;
  active: number;
  total: number;
  onNext: () => void;
  onPrevious: () => void;
  onClose: () => void;
  focusRequestId?: unknown;
  placeholder?: string;
};
export function FindBar({
  query,
  onQueryChange,
  active,
  total,
  onNext,
  onPrevious,
  onClose,
  focusRequestId,
  placeholder = "Find",
  className,
  onKeyDown,
  ...props
}: FindBarProps) {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [focusRequestId]);
  return (
    <div
      {...props}
      role="search"
      className={cx("dl-find-bar", className)}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === "Escape" && !event.repeat) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        } else if (event.key === "Enter" && event.target === input.current) {
          event.preventDefault();
          if (total > 0) (event.shiftKey ? onPrevious : onNext)();
        }
      }}
    >
      <input
        ref={input}
        value={query}
        onChange={(event) => onQueryChange(event.currentTarget.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <span className="dl-num" data-empty={total === 0 ? "" : undefined} aria-live="polite" aria-atomic="true">
        {total === 0 ? 0 : active}/{total}
      </span>
      <button type="button" aria-label="Previous match" disabled={total === 0} onClick={onPrevious}>
        <ChevronLeftGlyph />
      </button>
      <button type="button" aria-label="Next match" disabled={total === 0} onClick={onNext}>
        <ChevronRightGlyph />
      </button>
      <button type="button" aria-label="Close find" onClick={onClose}>
        <CloseGlyph />
      </button>
    </div>
  );
}
