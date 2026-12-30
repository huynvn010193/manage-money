import 'server-only';

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { summarize, summarizePlans, type Book, type BookPage, type Row } from './book';
import type { Measurement, ReconcileRow, ReconcileView, Reports } from './report';

let failedAttempts = 0;
let resetAttemptsAt = 0;

function configuration() {
  const pin = process.env.SAVINGS_PIN;
  const secret = process.env.SAVINGS_SESSION_SECRET;
  return pin && /^\d{5}$/.test(pin) && secret && secret.length >= 32 ? { pin, secret } : null;
}

function sign(value: string, pin: string, secret: string) {
  return createHmac('sha256', secret).update('savings:' + pin + ':' + value).digest();
}

export function savingsSession(pin: string): { token: string } | { error: string } {
  const config = configuration();
  if (!config) return { error: 'Chưa cấu hình mã mở khóa tiết kiệm trên máy chủ.' } as const;
  const now = Date.now();
  if (now >= resetAttemptsAt) {
    failedAttempts = 0;
    resetAttemptsAt = now + 60_000;
  }
  if (failedAttempts >= 5) return { error: 'Bạn đã nhập sai nhiều lần. Hãy thử lại sau một phút.' };
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (
    typeof pin !== 'string' || !/^\d{5}$/.test(pin) ||
    !timingSafeEqual(digest(pin), digest(config.pin))
  ) {
    failedAttempts++;
    return { error: 'Mã mở khóa không đúng.' };
  }
  failedAttempts = 0;
  const expires = String(now + 12 * 60 * 60 * 1000);
  return { token: expires + '.' + sign(expires, config.pin, config.secret).toString('hex') } as const;
}

export function savingsAllowed(token?: string) {
  const config = configuration();
  if (!config || typeof token !== 'string' || !/^\d{13}\.[a-f0-9]{64}$/.test(token)) return false;
  const [expires, signature] = token.split('.');
  return Number(expires) > Date.now() &&
    timingSafeEqual(Buffer.from(signature, 'hex'), sign(expires, config.pin, config.secret));
}

const liquidRows = (rows: ReconcileRow[]) => rows.filter((row) => row.kind !== 'savings');
const liquidMeasurement = (value: Measurement | null) =>
  value && { ...value, rows: liquidRows(value.rows) };

export function savingsBook(book: Book, allowed: boolean): BookPage {
  const { accounts, entries, financeHistory, latestReconciliation, opening, plans, debts } = book;
  const totals = summarize(entries);
  const planView = summarizePlans(plans, entries);
  const shared = { opening, plans, debts, totals };
  if (allowed) return { ...shared, accounts, entries, financeHistory, latestReconciliation, planView };

  const savings = new Set(accounts.filter((a) => a.kind === 'savings').map((a) => a.id));
  const visible = (row: Row) =>
    !savings.has(row.account) && !savings.has(row.destination) && !savings.has(row.savings ?? '');
  return {
    ...shared,
    accounts: accounts.filter((account) => account.kind !== 'savings'),
    entries: entries.filter(visible),
    financeHistory: financeHistory.filter(visible),
    latestReconciliation: liquidMeasurement(latestReconciliation),
    planView: {
      ...planView,
      items: planView.items.map((item) => ({ ...item, entries: item.entries.filter(visible) })),
      unlinked: planView.unlinked.filter(visible),
    },
  };
}

export function savingsReconciliation(view: ReconcileView, allowed: boolean): ReconcileView {
  return allowed ? view : {
    ...view,
    rows: liquidRows(view.rows),
    history: view.history.map((value) => ({ ...value, rows: liquidRows(value.rows) })),
  };
}

export function savingsReports(reports: Reports, allowed: boolean): Reports {
  const { selected } = reports;
  return allowed || !selected ? reports : {
    ...reports,
    selected: { ...selected, savings: null, latest: liquidMeasurement(selected.latest) },
  };
}
