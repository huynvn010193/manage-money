import 'server-only';

import { ObjectId } from 'mongodb';
import writeExcelFile, { type CellObject, type Row as ExcelRow } from 'write-excel-file/node';
import { loadBook } from './book-store';
import { isDebtKind, summarize, transactionLabels, type BookPage, type Row } from './book';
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

function journalDate(date: string, format = 'dd/mm'): CellObject {
  if (!dateValid(date)) return { value: date, align: 'center' };
  if (date < '1900-03-01') {
    const label = dateLabel(date);
    return { value: format === 'dd/mm' ? label.slice(0, 5) : label, align: 'center' };
  }
  return { value: new Date(date + 'T00:00:00Z'), format, align: 'center' };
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

function reportSheet(monthLabel: string, book: BookPage) {
  const entries = book.entries.filter((entry) => !isDebtKind(entry.kind))
    .sort((a, b) => a.date.localeCompare(b.date));
  const accounts = new Map(book.accounts.map((account) => [account.id, account.name]));
  const { income, expense } = book.totals;
  const remaining = book.opening === null ? null : book.opening + income - expense;
  const detailTotals = summarize(entries);
  const summaryStyle = { backgroundColor: '#E8F3ED', fontWeight: 'bold' as const };
  function reportMoney(amount: number | null): CellObject {
    const cell = currency(amount, true);
    if (!cell) return { value: '—', align: 'right' };
    if (typeof cell.value !== 'number') return cell;

    const groups = Math.floor((String(Math.abs(cell.value)).length - 1) / 3);
    // Literal dots keep the exported number's grouping under any Excel locale.
    return { ...cell, format: `0${'"."000'.repeat(groups)}" đ"` };
  }
  const summaryRow = (label: string, cell: CellObject): ExcelRow => [
    { value: label, ...summaryStyle },
    { ...cell, ...summaryStyle },
  ];
  const totals = [
    summaryRow('Tổng thu', reportMoney(income)),
    summaryRow('Tổng chi', reportMoney(expense)),
    summaryRow('Còn lại', reportMoney(remaining)),
  ];
  const data: ExcelRow[] = [
    [{ value: 'Báo cáo thu chi', fontSize: 16, fontWeight: 'bold', textColor: '#155944', height: 26 }],
    summaryRow('Tháng', { value: monthLabel.split('-').reverse().join('/'), align: 'right' }),
    summaryRow('Lưu động đầu kỳ', reportMoney(book.opening)),
    ...totals,
  ];
  if (detailTotals.income !== income || detailTotals.expense !== expense) {
    data.push([{
      value: 'Tổng quan có tính giao dịch Tiết kiệm. Chi tiết Tiết kiệm đang khóa.',
      fontStyle: 'italic', textColor: '#53605C', columnSpan: 7,
    }, null, null, null, null, null, null]);
  }
  data.push(
    [],
    ['Ngày', 'Nội dung', 'Số tiền', 'Loại', 'Tài khoản', 'Nhóm / Nơi nhận', 'Ghi chú'].map((value): CellObject => ({
      value, fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: '#155944', align: 'center', height: 22,
    })),
  );
  for (const entry of entries) {
    data.push([
      journalDate(entry.date, 'dd/mm/yyyy'),
      { value: entry.title, wrap: true },
      reportMoney(entry.amount),
      { value: entry.kind === 'interest' ? 'Thu' : transactionLabels[entry.kind], align: 'center' },
      { value: accounts.get(entry.account) ?? '', wrap: true },
      { value: entry.kind === 'transfer' ? accounts.get(entry.destination) ?? '' : entry.group, wrap: true },
      { value: entry.note, wrap: true },
    ]);
  }
  data.push([], [{ value: 'Tổng kết', fontWeight: 'bold', textColor: '#155944' }], ...totals);
  return {
    sheet: 'Báo cáo tổng',
    data,
    columns: [20, 42, 23, 13, 23, 25, 38].map((width) => ({ width })),
    orientation: 'landscape' as const,
  };
}

export async function exportPeriod(id: string, fullReport = false) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const periods = await ledger<Period>();
  const result = await readSnapshot(async (session) => {
    const period = await periods.findOne({ _id: new ObjectId(id), type: 'period' }, { session });
    if (!period) return null;

    if (period.status !== 'summary_only') {
      const book = savingsBook(await loadBook(period, session), false);
      const sheet = fullReport
        ? reportSheet(period.month_label, book)
        : journalSheet(period.month_label, book.entries);
      return { month: period.month_label, sheets: [sheet] };
    }

    const summary = period.summary;
    if (!summary || fullReport) return null;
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
