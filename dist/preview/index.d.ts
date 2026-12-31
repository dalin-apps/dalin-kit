import { type ReactNode } from "react";
import type { PreviewKind } from "./preview-kind.js";
export { previewKind, comparable, type PreviewKind } from "./preview-kind.js";
type Props = {
    kind: PreviewKind;
    url: string;
    name: string;
    fallback?: ReactNode;
    pdf?: (url: string, onFail: (reason: string | true) => void) => ReactNode;
};
export declare function PreviewBody(props: Props): import("react").JSX.Element;
//# sourceMappingURL=index.d.ts.map