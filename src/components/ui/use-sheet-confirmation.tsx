'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from './button';
import { mobileDialogQuery, ResponsiveDialog } from './responsive-dialog';

export function useSheetConfirmation() {
  const dialog = useRef<HTMLDialogElement>(null);
  const resolveConfirmation = useRef<((confirmed: boolean) => void) | null>(null);
  const [request, setRequest] = useState({ message: '', label: 'Xác nhận' });

  useEffect(() => () => { resolveConfirmation.current?.(false); }, []);

  async function confirm(message: string, label: string) {
    if (!window.matchMedia(mobileDialogQuery).matches) return window.confirm(message);
    const modal = dialog.current;
    if (!modal || modal.open || resolveConfirmation.current) return false;
    setRequest({ message, label });
    modal.returnValue = '';
    return new Promise<boolean>((resolve) => {
      resolveConfirmation.current = resolve;
      modal.showModal();
    });
  }

  const confirmation = (
    <ResponsiveDialog
      ref={dialog}
      className="book-dialog"
      aria-label="Xác nhận"
      onClose={(event) => {
        resolveConfirmation.current?.(event.currentTarget.returnValue === 'confirm');
        resolveConfirmation.current = null;
      }}
    >
      <div className="mobile-dialog-heading mb-3">
        <h2>Xác nhận</h2>
      </div>
      <p className="break-words">{request.message}</p>
      <form method="dialog" className="archive-actions">
        <Button value="cancel" variant="outline">Quay lại</Button>
        <Button value="confirm" variant="destructive">{request.label}</Button>
      </form>
    </ResponsiveDialog>
  );

  return { confirm, confirmation };
}
