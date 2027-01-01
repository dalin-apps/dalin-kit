"use client";
import { useCallback, useId, useRef, useState, type ReactNode } from "react";

/**
 * The short form a locked file opens to (0.36): one line, a password
 * field and Unlock, in the middle of the preview. A wrong try says so and
 * takes focus back to the field. The field clears after every try.
 */
export function PasswordPrompt({ incorrect, onSubmit }: { incorrect: boolean; onSubmit: (password: string) => void }) {
  const status = useId();
  return (
    <form
      className="mv-lock"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const form = event.currentTarget;
        const password = new FormData(form).get("password");
        form.reset();
        if (typeof password === "string" && password.length > 0) onSubmit(password);
      }}
    >
      <p id={status} className="mv-lock-line" role={incorrect ? "alert" : "status"} data-incorrect={incorrect ? "" : undefined}>
        {incorrect ? "Incorrect password. Try again." : "This file needs a password."}
      </p>
      <div className="mv-lock-row">
        <input
          className="mv-lock-field"
          type="password"
          name="password"
          aria-label="File password"
          aria-describedby={status}
          autoComplete="off"
          // A wrong try hands focus back so the next one can start at once.
          autoFocus={incorrect}
          required
        />
        <button type="submit" className="mv-lock-button">
          Unlock
        </button>
      </div>
    </form>
  );
}

/** pdf.js's `PasswordResponses`: 1 asks for a password, 2 says the last one was wrong. */
const PDF_INCORRECT = 2;

/**
 * The password form for an app that draws PDFs with pdf.js (0.36). Set
 * `onPassword` on the loading task. pdf.js keeps the bytes it fetched, so
 * a retry hands it only the password. Draw `prompt` in place of the pages
 * while it is not null.
 *
 * ```tsx
 * const { prompt, onPassword } = usePdfPassword();
 * const task = pdfjs.getDocument({ data });
 * task.onPassword = onPassword;
 * return prompt ?? <Pages />;
 * ```
 */
export function usePdfPassword(): { prompt: ReactNode; onPassword: (update: (password: string) => void, reason: number) => void; locked: boolean } {
  const [incorrect, setIncorrect] = useState<boolean | null>(null);
  const update = useRef<((password: string) => void) | null>(null);
  const onPassword = useCallback((next: (password: string) => void, reason: number) => {
    update.current = next;
    setIncorrect(reason === PDF_INCORRECT);
  }, []);
  const prompt =
    incorrect === null ? null : (
      <PasswordPrompt
        incorrect={incorrect}
        onSubmit={(password) => {
          const send = update.current;
          update.current = null;
          setIncorrect(null);
          send?.(password);
        }}
      />
    );
  return { prompt, onPassword, locked: incorrect !== null };
}
