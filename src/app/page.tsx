import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { BookOpen, CalendarDays, Database, RefreshCw, NotebookPen } from 'lucide-react';
import { CashBook } from '@/components/cash-book';
import { ExportExcelButton } from '@/components/export-excel-button';
import { PeriodForm } from '@/components/period-form';
import { readLedger } from '@/lib/ledger';
import { allowsBookRequest } from '@/lib/request-access';
import { vietnamDate } from '@/lib/period';
import { savingsBook } from '@/lib/savings-access';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ ky?: string; loai?: string }>;
}) {
  if (!allowsBookRequest(await headers())) notFound();
  const { ky, loai } = await searchParams;
  const filter = loai === 'income' || loai === 'expense' ? loai : '';
  const result = await readLedger(ky).catch(() => undefined);
  const month = result?.selected.month_label ?? vietnamDate().slice(0, 7);
  const periodActions = result && (
    <>
      <ExportExcelButton key={month} period={result.selected._id.toHexString()} month={month} />
      {result.isOpen && <PeriodForm month={month} previous={result.selected._id.toHexString()} />}
    </>
  );
  return (
    <>
      <header className={result ? 'desktop-only' : undefined}>
        <div className="wrap flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BookOpen size={28} strokeWidth={1.9} />
            Manage-money
          </div>
          <span className="flex items-center gap-2 text-xs font-medium">
            <Database size={15} />
            {result === undefined ? 'Mất kết nối' : 'MongoDB đã kết nối'}
          </span>
        </div>
      </header>
      <main id="so-thu-chi" className={result ? 'wrap mobile-book-page' : 'wrap'}>
        <div className="toolbar flex flex-wrap items-center justify-between gap-3">
          <h1>Sổ thu chi</h1>
          <div className="flex flex-wrap items-center gap-3">
            <details key={month} className="period-picker relative">
              <summary className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-white px-3 py-2">
                <CalendarDays size={17} />
                <span><span className={result ? 'desktop-only' : undefined}>Tháng </span>{month.split('-').reverse().join('/')}</span>
              </summary>
              <div className="period-options absolute top-full z-10 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-white p-1 shadow-sm">
                {result ? (
                  result.periods.map((period) => (
                    <Link
                      className="block p-2 hover:bg-muted"
                      key={period.month_label}
                      href={'/?ky=' + period.month_label}
                    >
                      {period.month_label.split('-').reverse().join('/')}{' '}
                      {period.status === 'open' ? '· Đang mở' : ''}
                    </Link>
                  ))
                ) : (
                  <p className="p-2">Chưa có kỳ</p>
                )}
              </div>
            </details>
            {periodActions && <div className="desktop-only flex items-center gap-3">{periodActions}</div>}
          </div>
        </div>
        {result === undefined ? (
          <section className="empty" role="alert">
            <h2>Chưa đọc được sổ thu chi</h2>
            <p>Hãy kiểm tra kết nối MongoDB rồi tải lại trang.</p>
            <Link href="/" className="flex items-center gap-2 underline">
              <RefreshCw size={16} />
              Thử lại
            </Link>
          </section>
        ) : (
          <>
            {result ? (
              <CashBook
                key={result.selected._id.toHexString() + ':' + filter}
                initial={savingsBook(result.book, false)}
                period={result.selected._id.toHexString()}
                month={month}
                today={vietnamDate()}
                start={result.selected.starts_on}
                end={result.selected.ends_on}
                filter={filter}
                mobileActions={periodActions}
              />
            ) : (
              <section className="ledger empty">
                <NotebookPen size={32} strokeWidth={1.6} />
                <h2>Bắt đầu sổ thu chi</h2>
                <p>
                  Nhập số lưu động đầu kỳ để bắt đầu theo dõi tháng{' '}
                  {month.split('-').reverse().join('/')}.
                </p>
                <PeriodForm month={month} />
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
