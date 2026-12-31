import 'server-only';

import { ObjectId } from 'mongodb';
import writeExcelFile, { type CellObject, type Row as ExcelRow } from 'write-excel-file/node';
import { loadBook } from './book-store';
import { summarize, type Row } from './book';
import { ledger, readSnapshot } from './db';
import type { Period } from './ledger';
import { dateLabel, dateValid, vnd } from './period';
import { summaryFields } from './report';
import { savingsBook } from './savings-access';

function currency(value: number | null, withUnit = false): CellObject | null {
  if (value === null) return null;
  // Excel keeps at most 15 significant digits in a numeric cell.
  if (Math.abs(value) >= 1e15) {
    return { value: withUnit ? vnd(value) : String(value), align: 'right' };
  }
  return { value, format: withUnit ? '#,##0" đ"' : '#,##0', align: 'right' };
}

function journalDate(date: string): CellObject {
  if (!dateValid(date)) return { value: date, align: 'center' };
  if (date < '1900-03-01') return { value: dateLabel(date).slice(0, 5), align: 'center' };
  return { value: new Date(date + 'T00:00:00Z'), format: 'dd/mm', align: 'center' };
}

const headings = (labels: string[]): ExcelRow => labels.map((value) => ({
  value,
  fontWeight: 'bold',
  color: '#FFFFFF',
  backgroundColor: '#155944',
}));

function journalSheet(monthLabel: string, entries: Row[]) {
  const [year, month] = monthLabel.split('-');
  const expenses = entries.filter((entry) => entry.kind === 'expense')
    .sort((a, b) => a.date.localeCompare(b.date));
  const data: ExcelRow[] = [
    [
      { value: `Tháng ${month} / ${year}`, fontSize: 19, textColor: '#2AA54A', height: 30 },
      null,
      { ...currency(summarize(expenses).expense, true), fontWeight: 'bold', fontSize: 14 },
    ],
    ['Chi tiêu ngày', 'Nội dung', 'Số tiền'].map((value, index): CellObject => ({
      value,
      fontWeight: 'bold',
      backgroundColor: '#95C47D',
      align: index === 0 ? 'left' : 'center',
      height: 22,
    })),
    ...expenses.map((entry, index): ExcelRow => [
      expenses[index - 1]?.date === entry.date ? null : journalDate(entry.date),
      { value: entry.title, align: 'center', wrap: true },
      currency(entry.amount, true),
    ]),
  ];

  return {
    sheet: 'Sổ thu chi',
    data,
    columns: [{ width: 28 }, { width: 48 }, { width: 24 }],
    orientation: 'landscape' as const,
    stickyRowsCount: 2,
  };
}

export async function exportPeriod(id: string) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const periods = await ledger<Period>();
  const result = await readSnapshot(async (session) => {
    const period = await periods.findOne({ _id: new ObjectId(id), type: 'period' }, { session });
    if (!period) return null;

    if (period.status !== 'summary_only') {
      const book = savingsBook(await loadBook(period, session), false);
      return { month: period.month_label, sheets: [journalSheet(period.month_label, book.entries)] };
    }

    const summary = period.summary;
    if (!summary) return null;
    const label = period.month_label.split('-').reverse().join('/');
    const data: ExcelRow[] = [
      headings(['Kỳ', 'Tổng chi', ...summaryFields.map(([, title]) => title)]),
      [label, currency(Number(summary.total_expense)), ...summaryFields.map(([key]) => (
        currency(summary[key] == null ? null : Number(summary[key]))
      ))],
    ];
    return {
      month: period.month_label,
      sheets: [{ sheet: 'Tổng hợp', data, columns: [14, 18, 24, 20, 16, 16, 16].map((width) => ({ width })) }],
    };
  });
  if (!result) return null;

  const file = await writeExcelFile(result.sheets).toArrayBuffer();
  return { month: result.month, file };
}
