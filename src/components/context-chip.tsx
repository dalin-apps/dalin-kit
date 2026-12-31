"use client";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx.js";
import { MiddleTruncate } from "./middle-truncate.js";
export type ContextChipKind = "file" | "pdf" | "note" | "event" | "todo" | "link";
export type ContextChipProps = Omit<ComponentProps<"button">, "children"> & {
  label: string;
  icon?: ReactNode;
  kind?: ContextChipKind;
  state?: "ready" | "pending" | "invalid";
};
const suffix = (text: string): readonly [string, string] => {
  const chars = Array.from(text);
  return [chars.slice(0, -14).join(""), chars.slice(-14).join("")];
};
export function ContextChip({ label, icon, kind = "file", state = "ready", className, ...props }: ContextChipProps) {
  return (
    <button
      type="button"
      {...props}
      className={cx("dl-context-chip", className)}
      aria-label={props["aria-label"] ?? label}
      data-kind={kind}
      data-state={state}
      aria-busy={state === "pending" || undefined}
      aria-invalid={state === "invalid" || undefined}
    >
      {icon ? (
        <span className="dl-context-chip-icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <MiddleTruncate split={suffix}>{label}</MiddleTruncate>
    </button>
  );
}
