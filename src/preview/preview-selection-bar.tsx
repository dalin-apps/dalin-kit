"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Check, Copy } from "lucide-react";
import { SelectionToolbar } from "../components/selection-toolbar.js";

const COPIED_MS = 1200;

/**
 * Clip-aware selection toolbar for text, Markdown and document previews.
 * Copies the selected quote and confirms inline with a 1200ms check icon,
 * with no toast.
 */
export function PreviewSelectionBar({ containerRef }: { containerRef: RefObject<HTMLElement | null> }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  const copyQuote = () => {
    const text = window.getSelection()?.toString() ?? "";
    if (!text.trim()) return;
    const write = navigator.clipboard?.writeText
      ? navigator.clipboard.writeText(text)
      : Promise.reject(new Error("Clipboard unavailable"));
    void write.then(
      () => {
        setCopied(true);
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          timer.current = null;
          setCopied(false);
        }, COPIED_MS);
      },
      () => undefined,
    );
  };

  return (
    <SelectionToolbar containerRef={containerRef} aria-label="Text selection actions">
      <button
        type="button"
        aria-label={copied ? "Copied quote" : "Copy quote"}
        title={copied ? "Copied" : "Copy quote"}
        onClick={copyQuote}
      >
        {copied ? <Check aria-hidden size={15} /> : <Copy aria-hidden size={15} />}
      </button>
    </SelectionToolbar>
  );
}
