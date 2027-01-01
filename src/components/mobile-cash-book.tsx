'use client';

import type { Ref } from 'react';
import {
  ArrowDownLeft, ArrowRightLeft, BookOpen, ChartColumn, ClipboardList, Ellipsis,
  Fuel, HandCoins, Plus, ReceiptText, Scale, Utensils, Wallet, type LucideIcon,
} from 'lucide-react';
import { isDebtKind, summarize, transactionLabels, type Row } from '@/lib/book';
import { dateLabel, vnd } from '@/lib/period';

function Shortcut({ label, icon: Icon, onClick, disabled }: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button type="button" className="mobile-book-shortcut" onClick={onClick} disabled={disabled} aria-haspopup="dialog">
      <Icon size={22} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function MobileOverview({ balance, closed, income, expense, pending, onAccounts, onPlans, onDebts, onReconcile }: {
  balance: number | null;
  closed: boolean;
  income: number;
  expense: number;
  pending: boolean;
  onAccounts: () => void;
  onPlans: () => void;
  onDebts: () => void;
  onReconcile: () => void;
}) {
  return (
    <section className="phone-only" aria-label="Tổng hợp kỳ đang xem">
      <dl className="mobile-book-balance">
        <div className="mobile-book-primary-balance">
          <dt>{closed ? 'Còn lại theo bảng' : 'Số dư hiện tại'}</dt>
          <dd>{vnd(balance)}</dd>
        </div>
        <div>
          <dt>Tổng thu</dt>
          <dd>{vnd(income)}</dd>
        </div>
        <div>
          <dt>Tổng chi</dt>
          <dd>{vnd(expense)}</dd>
        </div>
      </dl>
      <div className="mobile-book-shortcuts" aria-label="Lối tắt tài chính">
        <Shortcut label="Tài khoản" icon={Wallet} onClick={onAccounts} disabled={pending} />
        <Shortcut label="Dự tính" icon={ClipboardList} onClick={onPlans} disabled={pending} />
        <Shortcut label="Công nợ" icon={HandCoins} onClick={onDebts} disabled={pending} />
        <Shortcut label="Đối soát" icon={Scale} onClick={onReconcile} disabled={pending} />
      </div>
    </section>
  );
}

export function MobileNavigation({ pending, onAccounts, onReports, onAdd, addRef, onMore }: {
  pending: boolean;
  onAccounts: () => void;
  onReports: () => void;
  onAdd: () => void;
  addRef: Ref<HTMLButtonElement>;
  onMore: () => void;
}) {
  return (
    <div className="phone-only">
      <nav className="mobile-book-nav" aria-label="Điều hướng sổ thu chi" data-tab-style="center">
        <a className="mobile-book-shortcut" href="#so-thu-chi" aria-current="page">
          <BookOpen size={22} aria-hidden="true" />
          <span>Sổ thu chi</span>
        </a>
        <Shortcut label="Thống kê" icon={ChartColumn} onClick={onReports} disabled={pending} />
        <button ref={addRef} type="button" className="mobile-book-add" onClick={onAdd} disabled={pending} aria-label="Thêm giao dịch" aria-haspopup="dialog">
          <Plus size={26} aria-hidden="true" />
        </button>
        <Shortcut label="Tài khoản" icon={Wallet} onClick={onAccounts} disabled={pending} />
        <Shortcut label="Thêm" icon={Ellipsis} onClick={onMore} disabled={pending} />
      </nav>
    </div>
  );
}

function rowIcon(row: Row) {
  if (row.kind === 'transfer') return ArrowRightLeft;
  if (isDebtKind(row.kind)) return HandCoins;
  if (row.kind === 'income' || row.kind === 'interest') return ArrowDownLeft;
  const label = `${row.group} ${row.title}`.toLowerCase();
  if (/xăng|nhiên liệu/.test(label)) return Fuel;
  if (/ăn uống|ăn sáng|ăn trưa|ăn tối/.test(label)) return Utensils;
  return ReceiptText;
}

function amountLabel(row: Row) {
  if (row.kind === 'transfer') return vnd(row.amount);
  const outgoing = row.kind === 'expense' || row.kind === 'lend' || row.kind === 'repay_principal';
  return (outgoing ? '−' : '+') + vnd(row.amount);
}

export function MobileJournal({ days, today, names, planNames, showDailyExpense, pending, onEdit }: {
  days: Map<string, Row[]>;
  today: string;
  names: Map<string, string>;
  planNames: Map<string, string>;
  showDailyExpense: boolean;
  pending: boolean;
  onEdit: (row: Row) => void;
}) {
  return (
    <div className="phone-only mobile-journal">
      {[...days].map(([date, rows]) => {
        const expense = summarize(rows).expense;
        const day = date === today ? `Hôm nay, ${dateLabel(date).slice(0, 5)}` : dateLabel(date);
        return (
          <section key={date} aria-label={day}>
            <h3 className="mobile-journal-day">
              <span>{day}{date > today && ' · Tương lai'}</span>
              {showDailyExpense && (
                <strong><span className="sr-only">Đã chi </span>{expense > 0 && '−'}{vnd(expense)}</strong>
              )}
            </h3>
            <ul>
              {rows.map((row) => {
                const Icon = rowIcon(row);
                const highlighted = row.kind === 'expense' && row.highlighted;
                const planName = row.plan ? planNames.get(row.plan) : undefined;
                const detail = [highlighted && 'Nổi bật', row.group || transactionLabels[row.kind], names.get(row.account), planName && `Dự tính: ${planName}`]
                  .filter(Boolean).join(' · ');
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      className="phone-line"
                      data-highlighted={highlighted ? true : undefined}
                      onClick={() => onEdit(row)}
                      disabled={pending}
                    >
                      <span className="mobile-journal-icon"><Icon size={20} aria-hidden="true" /></span>
                      <span className="mobile-journal-entry">
                        {row.title}
                        <small>{detail}</small>
                      </span>
                      <b>{amountLabel(row)}</b>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
