import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ExportExcelButton } from '@/components/export-excel-button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { vnd } from '@/lib/period';
import type { ExpenseGroup } from '@/lib/report';
import { periodExpenseGroups } from '@/lib/report-store';
import { allowsBookRequest } from '@/lib/request-access';

export const metadata: Metadata = { title: 'Chi theo nhóm | Manage-money' };

const colors = ['var(--color-primary)', '#c43b3b', '#b78100', '#1d4ed8', '#8b4bb3'];
const otherColor = '#697772';
const amount = new Intl.NumberFormat('vi-VN');
const percentage = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });

function ExpenseBreakdown({ groups, total }: { groups: ExpenseGroup[]; total: number }) {
  const slices = groups.slice(0, colors.length).map((group, i) => ({
    sum: group.sum,
    color: colors[i],
  }));
  const otherCount = Math.max(0, groups.length - colors.length);
  if (otherCount) {
    const sum = groups.slice(colors.length).reduce((subtotal, group) => subtotal + group.sum, 0);
    slices.push({ sum, color: otherColor });
  }

  let cumulative = 0;
  const stops: string[] = [];
  for (const { sum, color } of slices) {
    const start = (100 * cumulative) / total;
    cumulative += sum;
    const end = stops.length === slices.length - 1 ? 100 : (100 * cumulative) / total;
    stops.push(`${color} ${start}% ${end}%`);
  }

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <section
        className="rounded-xl border border-border bg-white p-4 sm:p-5"
        aria-labelledby="expense-chart-title"
      >
        <h2 id="expense-chart-title">Cơ cấu chi tiêu</h2>
        <div className="grid min-h-52 place-items-center py-3 sm:min-h-64">
          <div className="relative grid aspect-square w-full max-w-45 place-items-center sm:max-w-55">
            <div
              className="absolute inset-0 rounded-full"
              role="img"
              aria-label="Biểu đồ vòng thể hiện tỷ trọng chi theo nhóm. Xem số liệu trong bảng Chi tiết theo nhóm."
              style={{ background: `conic-gradient(${stops.join(', ')})` }}
            />
            <div className="relative grid aspect-square w-[68%] content-center rounded-full bg-white p-2 text-center">
              <span className="text-xs text-muted-foreground">Tổng chi</span>
              <strong className="wrap-anywhere text-sm font-bold sm:text-base">{vnd(total)}</strong>
            </div>
          </div>
        </div>
        {otherCount > 0 && (
          <p className="text-sm text-muted-foreground">
            Phần màu xám gồm {otherCount} nhóm có mức chi thấp nhất.
          </p>
        )}
      </section>

      <section
        className="min-w-0 rounded-xl border border-border bg-white p-4 sm:p-5"
        aria-labelledby="expense-table-title"
      >
        <h2 id="expense-table-title" className="mb-2">Chi tiết theo nhóm</h2>
        <Table className="expense-group-table table-fixed" aria-labelledby="expense-table-title">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="w-[42%]">Nhóm</TableHead>
              <TableHead scope="col" className="w-[35%] text-right">Số tiền (đ)</TableHead>
              <TableHead scope="col" className="text-right">Tỷ trọng</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map(({ title, sum }, i) => {
              const share = sum / total;
              return (
                <TableRow key={title} className="hover:bg-transparent">
                  <TableHead scope="row" className="h-auto py-2 whitespace-normal">
                    <span className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 size-2.5 shrink-0 rounded-full"
                        style={{ background: colors[i] ?? otherColor }}
                      />
                      <span className="min-w-0 wrap-anywhere">{title}</span>
                    </span>
                  </TableHead>
                  <TableCell className="wrap-anywhere px-1 text-right text-xs font-semibold whitespace-normal sm:px-2 sm:text-sm">
                    {amount.format(sum)}
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground">
                    {share > 0 && share < 0.001 ? '< 0,1%' : percentage.format(share)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}

export default async function ExpenseGroupsPage({ params }: { params: Promise<{ id: string }> }) {
  if (!allowsBookRequest(await headers())) notFound();
  const { id } = await params;
  const report = await periodExpenseGroups(id).catch(() => undefined);
  if (report === null) notFound();
  if (!report) {
    return (
      <main className="wrap py-8">
        <h1>Chi theo nhóm</h1>
        <p role="alert" className="my-3">Chưa đọc được thống kê. Hãy tải lại trang để thử lại.</p>
        <Link className="inline-flex min-h-11 items-center text-primary underline" href="/">
          Về sổ thu chi
        </Link>
      </main>
    );
  }
  const monthText = report.month.split('-').reverse().join('/');

  return (
    <main className="mx-auto w-full max-w-[1092px] px-4 pt-6 pb-10 sm:pt-8">
      <Link
        className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        href={'/?ky=' + report.month}
      >
        <ArrowLeft size={16} aria-hidden="true" /> Sổ thu chi
      </Link>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1>Chi theo nhóm</h1>
          <p className="text-muted-foreground">Kỳ {monthText}</p>
        </div>
        <ExportExcelButton period={id} month={report.month} />
      </div>
      {report.total > 0 && report.groups.length > 0 ? (
        <ExpenseBreakdown groups={report.groups} total={report.total} />
      ) : (
        <div className="rounded-xl border border-border bg-white p-5">
          <p className="text-sm text-muted-foreground">Tổng chi</p>
          <strong className="text-lg">{vnd(report.total)}</strong>
          <p className="mt-2 text-muted-foreground">
            {report.status === 'summary_only'
              ? 'Kỳ này chỉ còn số liệu tổng hợp. Chi tiết theo nhóm đã được xóa.'
              : 'Kỳ này chưa có giao dịch chi.'}
          </p>
        </div>
      )}
    </main>
  );
}
