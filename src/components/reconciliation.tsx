'use client';

import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Scale, X } from 'lucide-react';
import { readReconciliation } from '@/app/actions';
import type { Change } from '@/lib/book';
import { dateLabel, dateValid, openingBalance, vnd } from '@/lib/period';
import type { Measurement, ReconcileRow, ReconcileView } from '@/lib/report';
import { DateInput } from './date-input';
import { Button } from './ui/button';
import { ResponsiveDialog } from './ui/responsive-dialog';

type Props = {
  openRef?: Ref<() => void>;
  period: string;
  savingsToken?: string;
  start: string;
  end: string;
  latest: Measurement | null;
  pending: boolean;
  writeError: string;
  clearError: () => void;
  save: (change: Change) => Promise<boolean>;
};

function previewAmount(raw = '') {
  const text = raw.trim().replace(/^−/, '-');
  const negative = text.startsWith('-');
  try {
    const amount = openingBalance(negative ? text.slice(1) : text);
    return amount === null ? null : negative ? -amount : amount;
  } catch {
    return null;
  }
}

function ReconcileNumbers({ book, rows }: { book: number | null; rows: ReconcileRow[] }) {
  const liquid = rows.filter((row) => row.kind !== 'savings');
  const recorded = rows.filter((row) => row.actual !== null);
  const missing = liquid.filter((row) => row.actual === null).length;
  const actual =
    liquid.length && !missing ? liquid.reduce((sum, row) => sum + row.actual!, 0) : null;
  const difference = actual !== null && book !== null ? book - actual : null;
  return (
    <>
      <dl className="plan-numbers reconcile-numbers">
        <div>
          <dt>Theo bảng E5</dt>
          <dd>{vnd(book)}</dd>
        </div>
        <div>
          <dt>Thực tế I8</dt>
          <dd>{vnd(actual)}</dd>
        </div>
        <div>
          <dt>Chênh lệch E5 − I8</dt>
          <dd>{vnd(difference)}</dd>
        </div>
      </dl>
      <p className="report-muted">
        {missing ? 'Còn ' + missing + ' tài khoản lưu động chưa nhập số thực tế. ' : ''}
        {book === null ? 'Nhập lưu động đầu kỳ để tính E5. ' : ''}
        {recorded.length > 0 &&
          'Tổng lệch các tài khoản đã nhập: ' +
            vnd(recorded.reduce((sum, row) => sum + row.book - row.actual!, 0))}
      </p>
    </>
  );
}

export function Reconciliation({
  openRef,
  period,
  savingsToken,
  start,
  end,
  latest,
  pending,
  writeError,
  clearError,
  save,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(end);
  const [view, setView] = useState<ReconcileView | null>(null);
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function load(date: string) {
    setLoading(true);
    setError('');
    try {
      const result = await readReconciliation(period, date, savingsToken);
      if (!result.data) {
        setError(result.error);
        return;
      }
      setView(result.data);
      const prior = result.data.history.find((row) => row.date === date);
      setRaw(
        Object.fromEntries(
          prior?.rows.flatMap((row) =>
            row.actual === null ? [] : [[row.id, String(row.actual)]],
          ) ?? [],
        ),
      );
    } catch {
      setError('Không đọc được số dư. Hãy thử lại.');
    } finally {
      setLoading(false);
    }
  }
  const disabled = loading || pending;
  const validDate = dateValid(date) && date >= start && date <= end;
  const rows = (view?.rows ?? []).map((row) => ({
    ...row,
    actual: previewAmount(raw[row.id]),
  }));
  const current = view?.date === date;
  function open() {
    clearError();
    setDone(false);
    ref.current?.showModal();
    const selected = validDate ? date : end;
    setDate(selected);
    void load(selected);
  }
  useImperativeHandle(openRef, () => open);

  return (
    <>
      <button
        className="finance-summary"
        type="button"
        aria-haspopup="dialog"
        disabled={pending}
        onClick={open}
      >
        <Scale size={21} aria-hidden="true" />
        <span>
          <span>Đối soát</span>
          <b>
            {latest?.stale
              ? 'Cần đối soát lại'
              : latest?.difference != null
                ? vnd(latest.difference)
                : 'Nhập số thực tế'}
          </b>
        </span>
      </button>
      <ResponsiveDialog
        ref={ref}
        className="book-dialog finance-dialog report-dialog"
        aria-labelledby="reconcile-title"
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className="finance-heading mobile-dialog-heading">
          <h2 id="reconcile-title">Đối soát số dư</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Đóng"
            disabled={pending}
            onClick={() => ref.current?.close()}
          >
            <X />
          </Button>
        </div>
        <div className="mt-3">
          <DateInput
            label="Ngày đối soát"
            value={date}
            min={start}
            max={end}
            disabled={disabled}
            onDateChange={(value) => {
              setDate(value);
              setDone(false);
              clearError();
              setError('');
              if (dateValid(value) && value >= start && value <= end) void load(value);
            }}
          />
          {date && !validDate && (
            <p className="report-muted mt-1">Nhập ngày trong kỳ theo dạng dd/mm/yyyy.</p>
          )}
        </div>
        {loading && (
          <p role="status" className="mt-3">
            Đang đọc số dư…
          </p>
        )}
        {(error || writeError) && (
          <p role="alert" className="mt-3">
            {error || writeError}
          </p>
        )}
        {error && (
          <Button
            type="button"
            variant="outline"
            className="mt-2"
            disabled={disabled}
            onClick={() => void load(date)}
          >
            Thử lại
          </Button>
        )}
        {done && (
          <p role="status" className="mt-3 text-primary">
            Đã lưu lần đối soát.
          </p>
        )}
        {view && current && !error && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              clearError();
              setDone(false);
              if (
                await save({
                  op: 'reconcile',
                  date,
                  actual: view.rows.map((row) => ({
                    account: row.id,
                    value: raw[row.id] ?? '',
                  })),
                })
              ) {
                setDone(true);
                await load(date);
              }
            }}
          >
            <ReconcileNumbers book={view.book} rows={rows} />
            {rows.map((row) => (
              <div key={row.id} className="reconcile-row">
                <strong>{row.name}</strong>
                <div>
                  <small>Theo sổ</small>
                  <b>{vnd(row.book)}</b>
                </div>
                <label>
                  Thực tế (đ)
                  <input
                    aria-label={'Thực tế ' + row.name}
                    inputMode="text"
                    placeholder="Chưa nhập"
                    value={raw[row.id] ?? ''}
                    maxLength={22}
                    disabled={disabled}
                    onChange={(e) => {
                      setRaw({ ...raw, [row.id]: e.target.value });
                      clearError();
                      setDone(false);
                    }}
                  />
                </label>
                <div>
                  <small>Lệch tài khoản</small>
                  <b>{vnd(row.actual === null ? null : row.book - row.actual)}</b>
                </div>
              </div>
            ))}
            {!rows.length && (
              <p className="report-muted my-3">Chưa có tài khoản tại ngày đã chọn.</p>
            )}
            <Button className="mt-4 h-10 w-full" disabled={disabled || !rows.length}>
              {pending ? 'Đang lưu…' : 'Lưu đối soát'}
            </Button>
          </form>
        )}
        {!!view?.history.length && (
          <section className="report-section">
            <h3>Lịch sử đối soát</h3>
            {view.history.map((item) => (
              <details key={item.key} className="reconcile-history">
                <summary>
                  <span>
                    {dateLabel(item.date)} ·{' '}
                    {new Date(item.savedAt).toLocaleTimeString('vi-VN', {
                      timeZone: 'Asia/Ho_Chi_Minh',
                    })}
                  </span>
                  <b>{item.stale ? 'Cần kiểm tra lại' : vnd(item.difference)}</b>
                </summary>
                <ReconcileNumbers book={item.book} rows={item.rows} />
                {item.rows.map((row) => (
                  <p key={row.id} className="report-pair">
                    <span>
                      {row.name} · Sổ {vnd(row.book)} · Thực tế {vnd(row.actual)}
                    </span>
                    <b>{vnd(row.actual === null ? null : row.book - row.actual)}</b>
                  </p>
                ))}
              </details>
            ))}
          </section>
        )}
      </ResponsiveDialog>
    </>
  );
}
