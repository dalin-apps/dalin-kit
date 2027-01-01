import { type ReactNode } from "react";
/**
 * The short form a locked file opens to (0.36): one line, a password
 * field and Unlock, in the middle of the preview. A wrong try says so and
 * takes focus back to the field. The field clears after every try.
 */
export declare function PasswordPrompt({ incorrect, onSubmit }: {
    incorrect: boolean;
    onSubmit: (password: string) => void;
}): import("react").JSX.Element;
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
export declare function usePdfPassword(): {
    prompt: ReactNode;
    onPassword: (update: (password: string) => void, reason: number) => void;
    locked: boolean;
};
//# sourceMappingURL=preview-password.d.ts.map