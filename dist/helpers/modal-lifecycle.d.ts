import { type PointerEvent, type KeyboardEvent, type RefObject } from "react";
export type ModalLifecycleOptions = {
    open: boolean;
    onClose: () => void;
    popupRef?: RefObject<HTMLElement | null>;
    restoreFocus?: boolean;
};
export declare function useModalLifecycle({ open, onClose, popupRef, restoreFocus }: ModalLifecycleOptions): {
    close: () => void;
    onKeyDown(event: KeyboardEvent<HTMLElement>): void;
    backdropProps: {
        onPointerDown(event: PointerEvent<HTMLElement>): void;
        onPointerUp(event: PointerEvent<HTMLElement>): void;
        onPointerCancel(): void;
    };
};
//# sourceMappingURL=modal-lifecycle.d.ts.map