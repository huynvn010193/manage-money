'use client';

import { useActionState, useId, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { beginPeriod, readReports } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { ResponsiveDialog } from '@/components/ui/responsive-dialog';
import { dateLabel, nextMonth, vnd } from '@/lib/period';
import type { PeriodDetail } from '@/lib/report';

export function PeriodForm({ month, previous = '' }: { month: string; previous?: string }) {
  const titleId = useId();
  const openingHelpId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, action, pending] = useActionState(beginPeriod, '');
  const [numbers, setNumbers] = useState<PeriodDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [readError, setReadError] = useState('');
  const [year, num] = (previous ? nextMonth(month) : month).split('-');
  const label = previous ? 'Chuyển kỳ mới' : 'Mở kỳ đầu tiên';
  async function readClosingTotals() {
    setNumbers(null);
    setLoading(true);
    setReadError('');
    try {
      const result = await readReports(previous);
      if (!result.data?.selected) {
        setReadError('Chưa đọc được tổng của kỳ này.');
        return;
      }
      setNumbers(result.data.selected);
    } catch {
      setReadError('Chưa đọc được tổng của kỳ này.');
    } finally {
      setLoading(false);
    }
  }
  const measurement = numbers?.latest;
  return (
    <>
      <Button
        className="h-10 px-4"
        onClick={() => {
          dialog.current?.showModal();
          if (previous) void readClosingTotals();
        }}
      >
        {label} <ArrowRight />
      </Button>
      <ResponsiveDialog
        ref={dialog}
        aria-labelledby={titleId}
        onCancel={(event) => { if (pending) event.preventDefault(); }}
      >
        <form action={action} className="grid gap-5">
          <div className="mobile-dialog-heading flex items-center justify-between">
            <h2 id={titleId} className="text-xl font-semibold">
              Mở kỳ tháng {num}/{year}
            </h2>
            <Button
              type="button"
              aria-label="Đóng"
              variant="ghost"
              size="icon"
              disabled={pending}
              onClick={() => dialog.current?.close()}
            >
              <X />
            </Button>
          </div>
          {previous && (
            <p>Kỳ {month.split('-').reverse().join('/')} sẽ đóng. Bạn vẫn có thể xem lại sổ cũ.</p>
          )}
          {loading && <p role="status">Đang đọc tổng kỳ…</p>}
          {readError && <p role="alert">{readError}</p>}
          {numbers && (
            <div>
              <dl className="plan-numbers">
                {(
                  [
                    ['Thu thêm', numbers.income],
                    ['Tổng chi', numbers.expense],
                    ['Còn theo bảng', numbers.expected],
                    ['Thực tế', measurement?.stale ? null : (measurement?.actual ?? null)],
                    ['Chênh lệch', measurement?.stale ? null : (measurement?.difference ?? null)],
                  ] as const
                ).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{vnd(value)}</dd>
                  </div>
                ))}
              </dl>
              {measurement && (
                <p className="report-muted">
                  Đối soát ngày {dateLabel(measurement.date)}
                  {measurement.stale ? ' · Cần kiểm tra lại' : ''}
                </p>
              )}
            </div>
          )}
          <input type="hidden" name="previous" value={previous} />
          <label className="grid gap-2 font-medium">
            Lưu động đầu kỳ (đ)
            <input
              className="rounded-lg border border-border p-3 text-base"
              name="opening"
              inputMode="numeric"
              placeholder="Ví dụ 1.500.000"
              aria-describedby={openingHelpId}
            />
            <span className="text-sm font-normal text-muted-foreground" id={openingHelpId}>
              Có thể để trống nếu bạn chưa có số dư đầu kỳ.
            </span>
          </label>
          {error && (
            <p role="alert" className="text-red-800">
              {error}
            </p>
          )}
          <Button className="h-11" disabled={pending || loading}>
            {pending ? 'Đang mở kỳ…' : label}
          </Button>
        </form>
      </ResponsiveDialog>
    </>
  );
}
