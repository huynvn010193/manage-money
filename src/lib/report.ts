import type { Account } from './book';

export const summaryFields = [
  ['discrepancy', 'Chênh lệch bảng tính'],
  ['future_fuel', 'Xăng xe Future'],
  ['electricity', 'Điện'],
  ['water', 'Nước'],
  ['incidental', 'Phát sinh'],
] as const;
export type SummaryField = (typeof summaryFields)[number][0];
export type Summary = { total_expense: number } & Record<SummaryField, number | null>;
export const emptySummary = (total_expense: number): Summary => ({
  total_expense,
  discrepancy: null,
  future_fuel: null,
  electricity: null,
  water: null,
  incidental: null,
});
export type SummaryInput = Record<SummaryField, string>;

export type ReconcileRow = {
  id: string;
  name: string;
  kind: Account['kind'];
  book: number;
  actual: number | null;
};
export type Measurement = {
  key: string;
  date: string;
  savedAt: string;
  book: number | null;
  rows: ReconcileRow[];
  actual: number | null;
  difference: number | null;
  stale: boolean;
};
export type ReconcileView = {
  date: string;
  book: number | null;
  rows: ReconcileRow[];
  history: Measurement[];
};
export type ReconcileInput = {
  date: string;
  actual: { account: string; value: string }[];
};

export type PeriodReportRow = {
  id: string;
  month: string;
  status: 'open' | 'closed' | 'summary_only';
  summary: Summary;
  archiveAllowed: boolean;
};
export type ExpenseGroup = { title: string; sum: number };
export type PeriodDetail = {
  id: string;
  income: number;
  expense: number;
  opening: number | null;
  expected: number | null;
  liquidStart: number;
  liquidEnd: number;
  savings: number | null;
  payable: number;
  receivable: number;
  plans: { planned: number; paid: number; remaining: number; over: number };
  categories: ExpenseGroup[];
  latest: Measurement | null;
};
export type Reports = {
  rows: PeriodReportRow[];
  selected: PeriodDetail | null;
  totalExpense: number;
};
export type ArchivePreview = {
  id: string;
  month: string;
  revision: number;
  amount: number;
  transactions: number;
  plans: number;
  reconciliations: number;
  suggested: number | null;
  suggestedDate: string | null;
};
