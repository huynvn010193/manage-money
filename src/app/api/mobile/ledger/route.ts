import { InputError, type Book } from '@/lib/book';
import { changeBook } from '@/lib/book-store';
import { readLedger } from '@/lib/ledger';
import { mobileCommand, type MobileBook, type MobileLedger } from '@/lib/mobile-ledger';
import { vietnamDate } from '@/lib/period';
import { allowsBookRequest } from '@/lib/request-access';
import { savingsBook } from '@/lib/savings-access';

const headers = { 'Cache-Control': 'private, no-store' };

function accepts(request: Request) {
  return request.headers.get('sec-fetch-site') !== 'cross-site' &&
    allowsBookRequest(request.headers);
}

function bookView(book: Book, closed: boolean): MobileBook {
  const { accounts, entries, opening, totals, planView, debts, latestReconciliation } = savingsBook(book, false);
  const balance = closed
    ? opening === null ? null : opening + totals.income - totals.expense
    : accounts.length > 0
      ? accounts.reduce((total, account) => total + account.balance, 0)
      : null;
  return {
    accounts,
    entries,
    totals,
    balance,
    plans: planView.items.map(({ id, title, amount, remaining }) => ({ id, title, amount, remaining })),
    balances: debts.reduce((total, debt) => {
      total[debt.direction] += debt.balance;
      return total;
    }, { payable: 0, receivable: 0 }),
    reconciliation: latestReconciliation && {
      date: latestReconciliation.date,
      actual: latestReconciliation.actual,
      difference: latestReconciliation.difference,
      stale: latestReconciliation.stale,
    },
  };
}

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers });
}

export async function GET(request: Request) {
  if (!accepts(request)) return error('Địa chỉ sổ thu chi không hợp lệ.', 404);
  const month = new URL(request.url).searchParams.get('month');
  if (month !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return error('Kỳ không hợp lệ.', 400);
  }
  try {
    const ledger = await readLedger(month ?? undefined);
    const periods = ledger?.periods.map((period) => ({
      id: period._id.toHexString(), month: period.month_label, closed: period.status !== 'open',
    })) ?? [];
    const period = periods.find((item) => item.month === ledger?.selected.month_label) ?? null;
    const data: MobileLedger = {
      today: vietnamDate(), periods, period,
      book: ledger && period ? bookView(ledger.book, period.closed) : null,
    };
    return Response.json(data, { headers });
  } catch {
    return error('Chưa tải được sổ thu chi. Hãy thử lại.', 503);
  }
}

// Native requests have no Origin header. Browser requests must still pass the same-origin check.
export async function POST(request: Request) {
  if (!accepts(request)) return error('Địa chỉ sổ thu chi không hợp lệ.', 404);
  if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json') {
    return error('Dữ liệu phải ở định dạng JSON.', 415);
  }
  const command = mobileCommand(await request.json().catch(() => null));
  if (!command) return error('Giao dịch không hợp lệ.', 400);

  try {
    await changeBook(command, false, { journalOnly: true });
    return Response.json({ ok: true }, { headers });
  } catch (cause) {
    if (cause instanceof InputError) return error(cause.message, 422);
    return error('Chưa lưu được giao dịch. Hãy thử lại.', 503);
  }
}
