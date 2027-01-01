'use client';

import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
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

function viewportPadding() {
  const viewport = window.visualViewport;
  if (!viewport) return '0px';
  const top = Math.max(0, viewport.offsetTop);
  const bottom = Math.max(0, window.innerHeight - viewport.height - top);
  return top || bottom ? `${top}px ${bottom}px` : '0px';
}

const serverViewportPadding = () => '0px';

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
  const padding = useSyncExternalStore(subscribeViewport, viewportPadding, serverViewportPadding);
  const fields = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    if (!open || padding === '0px') return;
    const scroller = fields.current;
    const focused = document.activeElement;
    if (!scroller || !(focused instanceof HTMLElement) || !scroller.contains(focused)) return;

    const frame = requestAnimationFrame(() => {
      const visible = scroller.getBoundingClientRect();
      const field = focused.getBoundingClientRect();
      const clippedBelow = field.bottom - visible.bottom + 8;
      const clippedAbove = field.top - visible.top - 8;
      if (clippedBelow > 0) scroller.scrollTop += clippedBelow;
      else if (clippedAbove < 0) scroller.scrollTop += clippedAbove;
    });
    return () => cancelAnimationFrame(frame);
  }, [open, padding]);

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
          <Sheet.Container className="book-dialog mobile-entry-sheet" style={{ paddingBlock: padding }}>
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
              <Sheet.Content disableDrag scrollClassName="entry-dialog-fields" scrollRef={fields}>
                <div className="grid gap-3">
                  {children}
                  <div>
                    {status}
                    <Button className="min-h-13 w-full text-base" disabled={pending}>Lưu</Button>
                  </div>
                </div>
              </Sheet.Content>
            </form>
          </Sheet.Container>
        </Dialog.Content>
        <Sheet.Backdrop className="mobile-entry-backdrop" />
      </Sheet>
    </Dialog.Root>
  );
}
