import { type ComponentProps, type ReactNode, type RefObject } from "react";
type PopupActions = {
    close: () => void;
};
export declare const PopupActionsProvider: import("react").Context<RefObject<PopupActions | null> | null>;
export declare function usePopupActionsRef<T extends PopupActions>(passed?: RefObject<T | null>): RefObject<T | null>;
export declare function closeOpenPopups(): void;
export declare function OpenPopupRegistration({ open }: {
    open?: boolean;
}): null;
export declare function RetainedWhileClosed({ open, children }: {
    open: boolean;
    children: ReactNode;
}): ReactNode;
export declare function renderRetainedPopup(props: ComponentProps<"div">, state: {
    open: boolean;
}): import("react").JSX.Element;
type EscapeDetails = {
    reason: string;
    event?: Event;
    cancel: () => void;
};
export declare function ignoreHeldEscape<D extends EscapeDetails>(onOpenChange?: (open: boolean, details: D) => void): (open: boolean, details: D) => void;
export {};
//# sourceMappingURL=open-popups.d.ts.map