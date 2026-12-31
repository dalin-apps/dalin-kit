import { type ComponentProps, type ReactNode } from "react";
export type SaveMarkProps = {
    status: "idle" | "saving" | "saved" | "error";
    saveId?: unknown;
    onRetry?: () => void;
    className?: string;
};
export declare function SaveMark({ status, saveId, onRetry, className }: SaveMarkProps): import("react").JSX.Element;
export declare function SettingsFilter({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
export type FoldedSettingsSectionProps = Omit<ComponentProps<"section">, "title" | "onChange"> & {
    title: ReactNode;
    query?: string;
    searchText?: string;
    searchMatches?: boolean;
    defaultOpen?: boolean;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
};
export declare function FoldedSettingsSection({ title, query, searchText, searchMatches, defaultOpen, open, onOpenChange, children, className, ...props }: FoldedSettingsSectionProps): import("react").JSX.Element;
export type ListRowLayoutProps = ComponentProps<"div"> & {
    label: ReactNode;
    value?: ReactNode;
    action?: ReactNode;
};
export declare function ListRowLayout({ label, value, action, className, children, ...props }: ListRowLayoutProps): import("react").JSX.Element;
//# sourceMappingURL=settings-feedback.d.ts.map