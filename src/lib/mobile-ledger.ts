import { isJournalKind, type BookPage, type Change, type Line } from './book';

export type MobilePeriod = {
  id: string;
  month: string;
  closed: boolean;
};

export type MobileBook = Pick<BookPage, 'accounts' | 'entries' | 'totals'> & {
  balance: number | null;
  plans: Pick<BookPage['planView']['items'][number], 'id' | 'title' | 'amount' | 'remaining'>[];
  balances: { payable: number; receivable: number };
  reconciliation: Pick<NonNullable<BookPage['latestReconciliation']>, 'date' | 'actual' | 'difference' | 'stale'> | null;
};

export type MobileLedger = {
  today: string;
  periods: MobilePeriod[];
  period: MobilePeriod | null;
  book: MobileBook | null;
};

export type MobileChange = Extract<Change, { op: 'save' | 'void' }>;
export type MobileCommand = { period: string; key: string; change: MobileChange };

const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const idValid = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
const revisionValid = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function mobileCommand(input: unknown): MobileCommand | null {
  const command = object(input);
  if (!command) return null;
  const { period, key } = command;
  if (!idValid(period) || typeof key !== 'string' ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key)) {
    return null;
  }

  const change = object(command.change);
  if (!change) return null;
  const { op, id, revision } = change;
  if (id !== undefined && (!idValid(id) || !revisionValid(revision))) return null;
  if (op === 'void' && idValid(id) && revisionValid(revision)) {
    return { period, key, change: { op, id, revision } };
  }
  if (op !== 'save' || (id === undefined && revision !== undefined)) return null;

  const source = object(change.line);
  if (!source) return null;
  const { kind, date, title, amount, account, destination, group, note } = source;
  if (!isJournalKind(kind) || typeof date !== 'string' || typeof title !== 'string' ||
    typeof amount !== 'string' || !idValid(account) || typeof group !== 'string' ||
    typeof note !== 'string' || (kind === 'transfer' && !idValid(destination))) return null;
  const line: Line = {
    kind, date, title, amount, account, group, note,
    destination: kind === 'transfer' && typeof destination === 'string' ? destination : '',
  };
  const target = idValid(id) && revisionValid(revision) ? { id, revision } : {};
  return { period, key, change: { op, ...target, line } };
}
