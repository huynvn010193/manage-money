'use client';

import { useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { Dialog } from 'radix-ui';
import { Sheet } from 'react-modal-sheet';
import { Button } from './ui/button';

function subscribeViewport(onChange: () => void) {
  const viewport = window.visualViewport;
  viewport?.addEventListener('resize', onChange);
  viewport?.addEventListener('scroll', onChange);
  return () => {
    viewport?.removeEventListener('resize', onChange);
    viewport?.removeEventListener('scroll', onChange);
  };
}

function viewportInset() {
  const viewport = window.visualViewport;
  if (!viewport) return '0px';
  const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
  return `${viewport.offsetTop}px 0 ${bottom}px`;
}

const serverViewportInset = () => '0px';

export function MobileEntrySheet({
  open, pending, onClose, onSave, panelRef, triggerRef, status, children,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSave: () => void;
  panelRef: RefObject<HTMLDivElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>;
  status: ReactNode;
  children: ReactNode;
}) {
  const inset = useSyncExternalStore(subscribeViewport, viewportInset, serverViewportInset);
  const reduceMotion = useReducedMotion();

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Sheet
        isOpen={open}
        onClose={onClose}
        detent="full"
        avoidKeyboard={false}
        disableDrag={pending}
        dragCloseThreshold={0.15}
        prefersReducedMotion={Boolean(reduceMotion)}
        style={{ inset }}
        unstyled
      >
        <Dialog.Content
          asChild
          forceMount
          ref={panelRef}
          aria-describedby={undefined}
          onPointerDownOutside={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus({ preventScroll: true });
          }}
        >
          <Sheet.Container className="book-dialog mobile-entry-sheet">
            <Sheet.Header className="entry-dialog-heading flex items-center justify-between">
              <Dialog.Title>Thêm giao dịch</Dialog.Title>
              <Button
                type="button"
                aria-label="Đóng"
                variant="ghost"
                size="icon"
                disabled={pending}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={onClose}
              >
                <X aria-hidden="true" />
              </Button>
            </Sheet.Header>
            <form onSubmit={(event) => { event.preventDefault(); onSave(); }}>
              <Sheet.Content disableDrag scrollClassName="entry-dialog-fields">
                <div className="grid gap-3">{children}</div>
              </Sheet.Content>
              <div className="phone-submit">
                {status}
                <Button className="h-11 w-full" disabled={pending}>Lưu</Button>
              </div>
            </form>
          </Sheet.Container>
        </Dialog.Content>
        <Sheet.Backdrop className="mobile-entry-backdrop" />
      </Sheet>
    </Dialog.Root>
  );
}
