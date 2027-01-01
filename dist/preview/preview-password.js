"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useId, useRef, useState } from "react";
/**
 * The short form a locked file opens to (0.36): one line, a password
 * field and Unlock, in the middle of the preview. A wrong try says so and
 * takes focus back to the field. The field clears after every try.
 */
export function PasswordPrompt({ incorrect, onSubmit }) {
    const status = useId();
    return (_jsxs("form", { className: "mv-lock", onSubmit: (event) => {
            event.preventDefault();
            event.stopPropagation();
            const form = event.currentTarget;
            const password = new FormData(form).get("password");
            form.reset();
            if (typeof password === "string" && password.length > 0)
                onSubmit(password);
        }, children: [_jsx("p", { id: status, className: "mv-lock-line", role: incorrect ? "alert" : "status", "data-incorrect": incorrect ? "" : undefined, children: incorrect ? "Incorrect password. Try again." : "This file needs a password." }), _jsxs("div", { className: "mv-lock-row", children: [_jsx("input", { className: "mv-lock-field", type: "password", name: "password", "aria-label": "File password", "aria-describedby": status, autoComplete: "off", 
                        // A wrong try hands focus back so the next one can start at once.
                        autoFocus: incorrect, required: true }), _jsx("button", { type: "submit", className: "mv-lock-button", children: "Unlock" })] })] }));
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
export function usePdfPassword() {
    const [incorrect, setIncorrect] = useState(null);
    const update = useRef(null);
    const onPassword = useCallback((next, reason) => {
        update.current = next;
        setIncorrect(reason === PDF_INCORRECT);
    }, []);
    const prompt = incorrect === null ? null : (_jsx(PasswordPrompt, { incorrect: incorrect, onSubmit: (password) => {
            const send = update.current;
            update.current = null;
            setIncorrect(null);
            send?.(password);
        } }));
    return { prompt, onPassword, locked: incorrect !== null };
}
//# sourceMappingURL=preview-password.js.map