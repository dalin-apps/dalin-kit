import { type ComponentProps } from "react";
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
export declare function FindBar({ query, onQueryChange, active, total, onNext, onPrevious, onClose, focusRequestId, placeholder, className, onKeyDown, ...props }: FindBarProps): import("react").JSX.Element;
//# sourceMappingURL=find-bar.d.ts.map