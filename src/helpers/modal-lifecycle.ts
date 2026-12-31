"use client";
import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent, type KeyboardEvent, type RefObject } from "react";
import { startedFromKeyboard } from "./input-modality.js";
export type ModalLifecycleOptions = {
  open: boolean;
  onClose: () => void;
  popupRef?: RefObject<HTMLElement | null>;
  restoreFocus?: boolean;
};
export function useModalLifecycle({ open, onClose, popupRef, restoreFocus = true }: ModalLifecycleOptions) {
  const opener = useRef<HTMLElement | null>(null);
  const keyboard = useRef(false);
  const pressed = useRef<number | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open && typeof document !== "undefined") {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      keyboard.current = startedFromKeyboard();
    }
  }
  const finish = useCallback(
    (byKeyboard: boolean) => {
      keyboard.current = byKeyboard;
      const active = document.activeElement;
      if (active instanceof HTMLElement && (!popupRef?.current || popupRef.current.contains(active))) active.blur();
      onClose();
    },
    [onClose, popupRef],
  );
  useLayoutEffect(() => {
    if (!open) return;
    return () => {
      pressed.current = null;
      if (restoreFocus && keyboard.current && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, [open, restoreFocus]);
  const close = useCallback(() => finish(startedFromKeyboard()), [finish]);
  return {
    close,
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (
        event.key !== "Escape" ||
        event.nativeEvent.isComposing ||
        event.nativeEvent.keyCode === 229 ||
        event.repeat ||
        event.defaultPrevented
      )
        return;
      keyboard.current = true;
      event.preventDefault();
      event.stopPropagation();
      finish(true);
    },
    backdropProps: {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        pressed.current = event.target === event.currentTarget && event.button === 0 ? event.pointerId : null;
      },
      onPointerUp(event: PointerEvent<HTMLElement>) {
        const dismiss = pressed.current === event.pointerId && event.target === event.currentTarget;
        pressed.current = null;
        if (dismiss) finish(false);
      },
      onPointerCancel() {
        pressed.current = null;
      },
    },
  };
}
