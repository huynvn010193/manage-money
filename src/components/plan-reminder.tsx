'use client';

import { useRef, useSyncExternalStore } from 'react';
import { Bell } from 'lucide-react';
import { Popover } from 'radix-ui';
import { planReminders, type BookPage } from '@/lib/book';
import { dateLabel, vietnamDate, vnd } from '@/lib/period';
import { Button } from './ui/button';

function subscribeDay(onChange: () => void) {
  const interval = window.setInterval(onChange, 60_000);
  document.addEventListener('visibilitychange', onChange);
  window.addEventListener('pageshow', onChange);
  return () => {
    window.clearInterval(interval);
    document.removeEventListener('visibilitychange', onChange);
    window.removeEventListener('pageshow', onChange);
  };
}

export function PlanReminder({
  items,
  initialDate,
  pending,
  onOpen,
}: {
  items: BookPage['planView']['items'];
  initialDate: string;
  pending: boolean;
  onOpen: () => void;
}) {
  const today = useSyncExternalStore(subscribeDay, vietnamDate, () => initialDate);
  const { date, plans } = planReminders(items, today);
  const trigger = useRef<HTMLButtonElement>(null);
  const openingPlans = useRef(false);
  const count = plans.length;

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button
          ref={trigger}
          type="button"
          variant="ghost"
          size="icon"
          className="relative size-11 aria-expanded:bg-muted"
          aria-label={count ? `Thông báo dự tính chi, ${count} lời nhắc` : 'Thông báo dự tính chi'}
        >
          <Bell className="size-5" aria-hidden="true" />
          {count > 0 && (
            <span aria-hidden="true" className="absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
              {count > 99 ? '99+' : count}
            </span>
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-30 max-h-[min(24rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-border bg-white shadow-lg"
          onCloseAutoFocus={(event) => {
            if (!openingPlans.current) return;
            event.preventDefault();
            openingPlans.current = false;
            trigger.current?.focus();
            onOpen();
          }}
        >
          <div className="px-4 pt-3 pb-2">
            <Popover.Title asChild>
              <h2>Nhắc dự tính chi</h2>
            </Popover.Title>
            {count > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                Ngày mai{' '}
                <time dateTime={date}>{dateLabel(date)}</time>
              </p>
            )}
          </div>
          {count > 0 ? (
            <>
              <ul className="space-y-2 px-4 pb-3">
                {plans.map((plan) => (
                  <li key={plan.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="min-w-0 wrap-anywhere">{plan.title}</span>
                    <span className="font-medium whitespace-nowrap">Còn {vnd(plan.remaining)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-end border-t border-border px-4 py-2">
                <Popover.Close asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 max-sm:min-h-11"
                    aria-haspopup="dialog"
                    disabled={pending}
                    onClick={() => { openingPlans.current = true; }}
                  >
                    Xem dự tính
                  </Button>
                </Popover.Close>
              </div>
            </>
          ) : (
            <p className="px-4 pb-4 text-sm text-muted-foreground">Chưa có lời nhắc.</p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
