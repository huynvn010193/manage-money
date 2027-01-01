import { dateValid, nextDay, openingBalance } from './period';
import type { Measurement, ReconcileInput } from './report';

export const kinds = { expense: 'Chi', income: 'Thu', transfer: 'Chuyển', interest: 'Tiền lãi' };
export const debtKinds = {
  lend: 'Cho vay',
  borrow: 'Đi vay',
  collect_principal: 'Thu gốc',
  repay_principal: 'Trả gốc',
};
export type DebtDirection = 'receivable' | 'payable';
export type DebtKind = keyof typeof debtKinds;
export const isDebtKind = (kind: string): kind is DebtKind => Object.hasOwn(debtKinds, kind);
export const isPrincipal = (kind: DebtKind) => kind === 'lend' || kind === 'borrow';
export function debtKind(direction: DebtDirection, principal: boolean): DebtKind {
  if (direction === 'receivable') return principal ? 'lend' : 'collect_principal';
  return principal ? 'borrow' : 'repay_principal';
}
export const transactionLabels = { ...kinds, ...debtKinds };
export const accountKinds = {
  cash: 'Tiền mặt',
  bank: 'Ngân hàng',
  wallet: 'Ví điện tử',
  savings: 'Tiết kiệm',
};
export type Line = {
  date: string;
  title: string;
  amount: string;
  kind: keyof typeof kinds;
  account: string;
  destination: string;
  group: string;
  note: string;
  savings?: string;
  highlighted?: boolean;
};
export type Row = Omit<Line, 'amount' | 'kind'> & {
  id: string;
  period: string;
  revision: number;
  amount: number;
  kind: keyof typeof transactionLabels;
  debt?: string;
  plan?: string;
};
export type Account = {
  id: string;
  name: string;
  kind: keyof typeof accountKinds;
  start: string;
  initial: number;
  balance: number;
  archived: boolean;
  revision: number;
};

export function flexibleJournalDate(
  kind: Row['kind'],
  account?: Account['kind'],
  destination?: Account['kind'],
) {
  return (
    (kind === 'income' || kind === 'expense' || kind === 'transfer') &&
    account !== 'savings' &&
    destination !== 'savings'
  );
}
export type AccountDeletion = Pick<Account, 'id' | 'name' | 'revision'> & { voidedCount: number };
export type Debt = {
  id: string;
  counterparty: string;
  direction: DebtDirection;
  start: string;
  opening: number;
  balance: number;
  principal: number;
  paid: number;
  note: string;
};
export type Plan = {
  id: string;
  title: string;
  date?: string;
  amount: number;
  note: string;
  revision: number;
};
export type Book = {
  entries: Row[];
  accounts: Account[];
  opening: number | null;
  debts: Debt[];
  financeHistory: Row[];
  plans: Plan[];
  latestReconciliation: Measurement | null;
};
export type BookPage = Book & {
  totals: ReturnType<typeof summarize>;
  planView: ReturnType<typeof summarizePlans>;
};
export type Change =
  | {
      op: 'account';
      id?: string;
      revision?: number;
      name: string;
      kind: Account['kind'];
      start: string;
      initial: string;
      archive: boolean;
    }
  | ({ op: 'delete-account' } & Omit<AccountDeletion, 'name'>)
  | { op: 'opening'; value: string }
  | ({ op: 'reconcile' } & ReconcileInput)
  | {
      op: 'plan';
      id?: string;
      revision?: number;
      title: string;
      date?: string;
      amount: string;
      note: string;
    }
  | { op: 'cancel-plan'; id: string; revision: number }
  | { op: 'link-plan'; id: string; revision: number; plan: string | null }
  | {
      op: 'debt';
      counterparty: string;
      direction: DebtDirection;
      mode: 'opening' | 'new';
      date: string;
      amount: string;
      account: string;
      note: string;
    }
  | {
      op: 'debt-entry';
      debt: string;
      id?: string;
      revision?: number;
      date: string;
      amount: string;
      account: string;
      note: string;
    }
  | { op: 'void'; id: string; revision: number }
  | { op: 'highlight-expense'; id: string; revision: number; highlighted: boolean }
  | { op: 'save'; id?: string; revision?: number; line: Line };
export type Request = { period: string; key: string; change: Change };
export type Field = Exclude<keyof Line, 'savings' | 'highlighted'>;
export class InputError extends Error {
  constructor(
    message: string,
    readonly field?: Field,
  ) {
    super(message);
  }
}
export function parseLine(line: Line) {
  if (!dateValid(line.date)) throw new InputError('Nhập ngày hợp lệ theo dạng dd/mm/yyyy.', 'date');
  if (!line.title.trim() || line.title.length > 240)
    throw new InputError('Nhập nội dung từ 1 đến 240 ký tự.', 'title');
  let amount;
  try {
    amount = openingBalance(line.amount);
  } catch {
    amount = null;
  }
  if (!amount || amount <= 0)
    throw new InputError('Số tiền phải là số nguyên lớn hơn 0 đ.', 'amount');
  if (!Object.hasOwn(kinds, line.kind)) throw new InputError('Chọn loại giao dịch.', 'kind');
  if (line.highlighted !== undefined && typeof line.highlighted !== 'boolean')
    throw new InputError('Dấu nổi bật không hợp lệ.');
  if (!line.account) throw new InputError('Chọn tài khoản.', 'account');
  if (line.kind === 'transfer' && (!line.destination || line.account === line.destination))
    throw new InputError('Chọn tài khoản nhận khác tài khoản nguồn.', 'destination');
  if (line.group.length > 80 || line.note.length > 500)
    throw new InputError(
      'Nhóm tối đa 80 ký tự, ghi chú tối đa 500 ký tự.',
      line.group.length > 80 ? 'group' : 'note',
    );
  return {
    ...line,
    title: line.title.trim(),
    group: line.kind === 'transfer' ? '' : line.group.trim(),
    note: line.note.trim(),
    amount,
  };
}
export function summarize(rows: Row[]) {
  let income = 0,
    expense = 0;
  for (const r of rows) {
    if (r.kind === 'expense') expense += r.amount;
    if (r.kind === 'income' || r.kind === 'interest') income += r.amount;
  }
  return { income, expense };
}

export function summarizePlans(plans: Plan[], entries: Row[]) {
  const expenses = entries.filter((entry) => entry.kind === 'expense');
  const linked = Map.groupBy(expenses, (entry) => entry.plan);
  const items = plans.map((plan) => {
    const entries = linked.get(plan.id) ?? [];
    const paid = entries.reduce((sum, entry) => sum + entry.amount, 0);
    return {
      ...plan,
      entries,
      paid,
      remaining: Math.max(0, plan.amount - paid),
      over: Math.max(0, paid - plan.amount),
    };
  });
  const totals = items.reduce(
    (sum, plan) => ({
      planned: sum.planned + plan.amount,
      paid: sum.paid + plan.paid,
      remaining: sum.remaining + plan.remaining,
      over: sum.over + plan.over,
    }),
    { planned: 0, paid: 0, remaining: 0, over: 0 },
  );
  return { items, totals, unlinked: linked.get(undefined) ?? [] };
}

export function planReminders(items: BookPage['planView']['items'], today: string) {
  const date = nextDay(today);
  const plans = items.filter((item) => item.date === date && item.remaining > 0);
  return { date, plans };
}

export function blank(
  date: string,
  account: string,
  kind: Line['kind'] = 'expense',
  destination = '',
): Line {
  return { date, account, kind, destination, title: '', amount: '', group: '', note: '' };
}
