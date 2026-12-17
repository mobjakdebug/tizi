import { useEffect, useRef } from 'react';

/** Keep keyboard focus inside the topmost dialog and restore its trigger on close. */
export function useDialogFocus(open: boolean) {
  const outsideFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const rememberFocus = (event: FocusEvent) => {
      const element = event.target;
      if (element instanceof HTMLElement && !element.closest('[role="dialog"][aria-modal="true"]'))
        outsideFocus.current = element;
    };
    document.addEventListener('focusin', rememberFocus);
    return () => document.removeEventListener('focusin', rememberFocus);
  }, []);
  useEffect(() => {
    if (!open) return;
    const previous = outsideFocus.current;
    const dialogs = Array.from(
      document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')
    );
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) return;
    const controls = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'
        )
      ).filter((element) => element.getClientRects().length > 0);
    const focusTimer = requestAnimationFrame(() => {
      if (!dialog.contains(document.activeElement)) (controls()[0] || dialog).focus();
    });
    dialog.tabIndex = -1;
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const openDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (openDialogs[openDialogs.length - 1] !== dialog) return;
      const list = controls();
      const first = list[0];
      const last = list[list.length - 1];
      if (!first) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', trap, true);
    return () => {
      cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', trap, true);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);
}
