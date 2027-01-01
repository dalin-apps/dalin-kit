import { type ReactNode } from "react";
import { type ImageSet } from "./preview-doc-views.js";
import type { PreviewKind } from "./preview-kind.js";
export { previewKind, comparable, type PreviewKind } from "./preview-kind.js";
export type { ImageSet } from "./preview-doc-views.js";
export * from "./image-stage.js";
export { PasswordPrompt, usePdfPassword } from "./preview-password.js";
export { isEncryptedOffice, isEncryptedPdf, PasswordError } from "./preview-lock.js";
type Props = {
    kind: PreviewKind;
    url: string;
    name: string;
    fallback?: ReactNode;
    pdf?: (url: string, onFail: (reason: string | true) => void) => ReactNode;
    /** The pictures an image steps through with the side arrows and the pager (0.35). */
    imageSet?: ImageSet;
};
export declare function PreviewBody(props: Props): import("react").JSX.Element;
//# sourceMappingURL=index.d.ts.map