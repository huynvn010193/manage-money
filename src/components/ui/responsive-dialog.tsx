'use client';

import { useLayoutEffect, useRef, useState, type ComponentPropsWithRef, type PointerEvent } from 'react';
import { cn } from '@/lib/utils';

export const mobileDialogQuery = '(max-width: 740px)';

export function ResponsiveDialog({
  className, onToggle, fullHeightOnMobile = false, ...props
}: ComponentPropsWithRef<'dialog'> & { fullHeightOnMobile?: boolean }) {
  const [openDialog, setOpenDialog] = useState<HTMLDialogElement | null>(null);
  const drag = useRef<{ pointer: number; x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !openDialog) return;

    const fitSheet = () => {
      const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      openDialog.style.setProperty('--mobile-dialog-bottom', `${bottom}px`);
      openDialog.style.setProperty('--mobile-dialog-height', `${viewport.height}px`);
    };

    fitSheet();
    viewport.addEventListener('resize', fitSheet);
    viewport.addEventListener('scroll', fitSheet);
    return () => {
      viewport.removeEventListener('resize', fitSheet);
      viewport.removeEventListener('scroll', fitSheet);
      openDialog.style.removeProperty('--mobile-dialog-bottom');
      openDialog.style.removeProperty('--mobile-dialog-height');
    };
  }, [openDialog]);

  function startDrag(event: PointerEvent<HTMLDialogElement>) {
    if (event.pointerType !== 'touch' || !event.isPrimary || !window.matchMedia(mobileDialogQuery).matches) return;
    if (!(event.target instanceof Element) || event.target.closest('button, a')) return;
    const heading = event.target.closest('.mobile-dialog-heading');
    if (!heading || heading.querySelector('button[aria-label="Đóng"]:disabled')) return;

    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.setAttribute('data-dragging', '');
  }

  function moveDrag(event: PointerEvent<HTMLDialogElement>) {
    const start = drag.current;
    if (start?.pointer !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - start.y);
    event.currentTarget.style.setProperty('--mobile-dialog-transform', `translateY(${distance}px)`);
  }

  function finishDrag(event: PointerEvent<HTMLDialogElement>) {
    const start = drag.current;
    if (start?.pointer !== event.pointerId) return;
    const dialog = event.currentTarget;
    drag.current = null;
    dialog.removeAttribute('data-dragging');
    dialog.style.removeProperty('--mobile-dialog-transform');
    const distance = event.clientY - start.y;
    if (event.type !== 'pointerup' || distance < 80 || distance <= Math.abs(event.clientX - start.x)) return;

    if (typeof dialog.requestClose === 'function') dialog.requestClose();
    else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  }

  return (
    <dialog
      {...props}
      className={cn('mobile-sheet-dialog', className)}
      data-mobile-full={fullHeightOnMobile || undefined}
      onToggle={(event) => {
        setOpenDialog(event.currentTarget.open ? event.currentTarget : null);
        onToggle?.(event);
      }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onLostPointerCapture={finishDrag}
    />
  );
}
