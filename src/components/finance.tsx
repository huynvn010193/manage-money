'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  HandCoins,
  LockKeyhole,
  PiggyBank,
  Plus,
  X,
} from 'lucide-react';
import {
  blank,
  transactionLabels,
  type Account,
  type Book,
  type Change,
  type Debt,
  type DebtDirection,
  type Row,
} from '@/lib/book';
import { dateLabel, parseDateInput, vnd } from '@/lib/period';
import { DateInput } from './date-input';
import { Button } from './ui/button';
import { ResponsiveDialog } from './ui/responsive-dialog';

type SavingOperation = 'deposit' | 'withdraw' | 'interest';
export type FinanceView =
  | { screen: 'savings' | 'debts' | 'saving-new' | 'debt-new' }
  | { screen: 'saving-unlock' }
  | { screen: 'saving-move'; accountId: string; operation: SavingOperation }
  | { screen: 'debt-move'; debtId: string; row?: Row };

const savingsLabels = {
  deposit: 'Gửi tiết kiệm',
  withdraw: 'Rút tiết kiệm',
  interest: 'Ghi lãi thực nhận',
};
const directionNames = { receivable: 'Phải thu', payable: 'Phải trả' };
const text = (form: FormData, key: string) => String(form.get(key) ?? '');
const formDate = (form: FormData) => parseDateInput(text(form, 'date')) ?? '';
const units = (rows: Debt[]) => rows.reduce((sum, row) => sum + row.balance, 0);

type Props = {
  book: Book;
  period: string;
  start: string;
  date: string;
  today: string;
  view: FinanceView | null;
  open: (view: FinanceView | null) => void;
  savingsUnlocked: boolean;
  unlock: (pin: string) => Promise<void>;
  save: (change: Change) => Promise<boolean>;
  cancel: (row: Row) => Promise<void>;
  pending: boolean;
  error: string;
};

function AccountSelect({
  options,
  value,
  label,
}: {
  options: Account[];
  value?: string;
  label: string;
}) {
  return (
    <label>
      {label}
      <select name="account" defaultValue={value ?? options[0]?.id ?? ''} required>
        <option value="" disabled>
          Chọn tài khoản
        </option>
        {options.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Amount({ value = '', label = 'Số tiền (đ)' }: { value?: string; label?: string }) {
  return (
    <label>
      {label}
      <input
        name="amount"
        inputMode="numeric"
        autoComplete="off"
        placeholder="Ví dụ 300.000"
        defaultValue={value}
        maxLength={22}
        required
      />
    </label>
  );
}

function Dates({
  min,
  max,
  date,
  label = 'Ngày giao dịch',
}: {
  min?: string;
  max: string;
  date: string;
  label?: string;
}) {
  return <DateInput label={label} name="date" min={min} max={max} defaultValue={date} required />;
}

function Note({ value = '' }: { value?: string }) {
  return (
    <label>
      Ghi chú
      <input name="note" maxLength={500} defaultValue={value} placeholder="Tùy chọn" />
    </label>
  );
}

function FinanceForm({
  onSubmit,
  pending,
  error,
  label,
  pendingLabel = 'Đang lưu…',
  children,
}: {
  onSubmit: (form: FormData) => void;
  pending: boolean;
  error: string;
  label: string;
  pendingLabel?: string;
  children: ReactNode;
}) {
  return (
    <form
      className="finance-form"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!pending) onSubmit(new FormData(event.currentTarget));
      }}
    >
      <fieldset disabled={pending}>{children}</fieldset>
      <div className="finance-submit">
        {error && <p role="alert">{error}</p>}
        <Button disabled={pending} className="h-10 w-full">
          {pending ? pendingLabel : label}
        </Button>
      </div>
    </form>
  );
}

function History({
  rows,
  accounts,
  renderAction,
  savings,
}: {
  rows: Row[];
  accounts: Map<string, string>;
  renderAction?: (row: Row) => ReactNode;
  savings?: string;
}) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Chưa có giao dịch.</p>;
  return (
    <ul className="finance-history">
      {rows.map((row) => {
        const label =
          row.kind === 'transfer' && savings
            ? row.account === savings
              ? 'Rút gốc'
              : 'Gửi gốc'
            : transactionLabels[row.kind];
        const account = accounts.get(row.account) ?? 'Tài khoản đã lưu';
        const receiving = accounts.get(row.destination);
        return (
          <li key={row.id}>
            <div>
              <b>{label}</b>
              <small>
                {dateLabel(row.date)} · {account}
                {receiving ? ' → ' + receiving : ''}
              </small>
              {row.note && <small className="break-words">{row.note}</small>}
            </div>
            <div className="text-right">
              <b>{vnd(row.amount)}</b>
              {renderAction?.(row)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Finance({
  book,
  period,
  start,
  date,
  today,
  view,
  open,
  savingsUnlocked,
  unlock,
  save,
  cancel,
  pending,
  error,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const hasView = view !== null;
  useEffect(() => {
    const modal = dialog.current;
    if (hasView && modal && !modal.open) modal.showModal();
    if (!hasView && modal?.open) modal.close();
  }, [hasView]);

  const savingAccounts = book.accounts.filter((a) => a.kind === 'savings');
  const activeAccounts = book.accounts.filter((a) => !a.archived);
  const liquid = activeAccounts.filter((a) => a.kind !== 'savings');
  const accountNames = new Map(book.accounts.map((a) => [a.id, a.name]));
  const selectedSaving =
    view?.screen === 'saving-move'
      ? savingAccounts.find((a) => a.id === view.accountId)
      : undefined;
  const selectedDebt =
    view?.screen === 'debt-move' ? book.debts.find((d) => d.id === view.debtId) : undefined;
  const receivables = book.debts.filter((d) => d.direction === 'receivable');
  const payables = book.debts.filter((d) => d.direction === 'payable');
  const isSaving = !!view?.screen.startsWith('saving');
  const back: FinanceView = { screen: isSaving ? 'savings' : 'debts' };
  const title =
    view?.screen === 'saving-unlock'
      ? 'Mở khóa Tiết kiệm'
      : view?.screen === 'saving-new'
      ? 'Thêm khoản tiết kiệm'
      : view?.screen === 'debt-new'
        ? 'Thêm khoản công nợ'
        : view?.screen === 'saving-move'
          ? savingsLabels[view.operation]
          : view?.screen === 'debt-move'
            ? view.row
              ? 'Sửa giao dịch công nợ'
              : selectedDebt?.direction === 'payable'
                ? 'Trả gốc'
                : 'Thu gốc'
            : isSaving
              ? 'Tiết kiệm'
              : 'Công nợ';
  const root = view?.screen === 'savings' || view?.screen === 'debts' || view?.screen === 'saving-unlock';
  async function commit(change: Change) {
    if (await save(change)) open(back);
  }
  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-haspopup="dialog"
        onClick={() => open({ screen: savingsUnlocked ? 'savings' : 'saving-unlock' })}
        className="finance-summary"
      >
        {savingsUnlocked ? <PiggyBank size={21} aria-hidden="true" /> : <LockKeyhole size={21} aria-hidden="true" />}
        <span>
          <span>Tiết kiệm</span>
          <b>{savingsUnlocked ? vnd(savingAccounts.reduce((sum, a) => sum + a.balance, 0)) : 'Đang khóa'}</b>
        </span>
      </button>
      <button
        type="button"
        disabled={pending}
        aria-haspopup="dialog"
        onClick={() => open({ screen: 'debts' })}
        className="finance-summary"
      >
        <HandCoins size={21} aria-hidden="true" />
        <span>
          <span>Công nợ</span>
          <span className="finance-balances">
            <span>
              Phải trả <b>{vnd(units(payables))}</b>
            </span>
            <span>
              Phải thu <b>{vnd(units(receivables))}</b>
            </span>
          </span>
        </span>
      </button>
      <ResponsiveDialog
        ref={dialog}
        aria-labelledby="finance-title"
        className="book-dialog finance-dialog"
        onCancel={(e) => {
          e.preventDefault();
          if (!pending) open(null);
        }}
      >
        <div className="finance-heading mobile-dialog-heading">
          {!root && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Quay lại"
              disabled={pending}
              onClick={() => open(back)}
            >
              <ArrowLeft />
            </Button>
          )}
          <h2 id="finance-title">{title}</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Đóng"
            disabled={pending}
            onClick={() => open(null)}
          >
            <X />
          </Button>
        </div>
        {view?.screen === 'saving-unlock' && (
          <FinanceForm
            label="Mở khóa"
            pendingLabel="Đang mở khóa…"
            pending={pending}
            error={error}
            onSubmit={(form) => void unlock(text(form, 'pin'))}
          >
            <label>
              Mã mở khóa
              <input
                name="pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{5}"
                maxLength={5}
                autoComplete="off"
                autoFocus
                required
              />
            </label>
          </FinanceForm>
        )}
        {view?.screen === 'savings' && (
          <>
            {error && <p role="alert">{error}</p>}
            {!savingAccounts.length && (
              <p className="my-4 text-muted-foreground">
                Thêm khoản tiết kiệm để theo dõi số dư, gửi gốc, rút gốc và nhận lãi.
              </p>
            )}
            {savingAccounts.map((a) => {
              const history = book.financeHistory.filter(
                (r) => r.account === a.id || r.destination === a.id || r.savings === a.id,
              );
              const received = history
                .filter((r) => r.kind === 'transfer' && r.destination === a.id)
                .reduce((sum, r) => sum + r.amount, 0);
              const withdrawn = history
                .filter((r) => r.kind === 'transfer' && r.account === a.id)
                .reduce((sum, r) => sum + r.amount, 0);
              const interest = history
                .filter((r) => r.kind === 'interest' && (r.savings ?? r.account) === a.id)
                .reduce((sum, r) => sum + r.amount, 0);
              return (
                <article className="finance-item" key={a.id}>
                  <div className="finance-item-title">
                    <h3>
                      {a.name}
                      {a.archived && <small> · Đã ngừng dùng</small>}
                    </h3>
                    <strong>{vnd(a.balance)}</strong>
                  </div>
                  <small className="text-muted-foreground">
                    Số dư khi bắt đầu {vnd(a.initial)}
                  </small>
                  <small className="block text-muted-foreground">
                    Gốc đã gửi {vnd(received)} · Đã rút {vnd(withdrawn)} · Lãi đã ghi{' '}
                    {vnd(interest)}
                  </small>
                  {!a.archived && (
                    <div className="finance-buttons">
                      <Button
                        type="button"
                        onClick={() =>
                          open({ screen: 'saving-move', accountId: a.id, operation: 'deposit' })
                        }
                        disabled={pending || !liquid.length}
                      >
                        <ArrowDownToLine />
                        Gửi gốc
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          open({ screen: 'saving-move', accountId: a.id, operation: 'withdraw' })
                        }
                        disabled={pending || !liquid.length || a.balance <= 0}
                      >
                        <ArrowUpFromLine />
                        Rút gốc
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          open({ screen: 'saving-move', accountId: a.id, operation: 'interest' })
                        }
                        disabled={pending}
                      >
                        Ghi lãi
                      </Button>
                    </div>
                  )}
                  {!a.archived && !liquid.length && (
                    <small className="text-muted-foreground">
                      Thêm một tài khoản tiền mặt, ngân hàng hoặc ví để gửi và rút.
                    </small>
                  )}
                  <details>
                    <summary>Lịch sử</summary>
                    <History savings={a.id} accounts={accountNames} rows={history} />
                  </details>
                </article>
              );
            })}
            <Button type="button" className="mt-4" onClick={() => open({ screen: 'saving-new' })}>
              <Plus />
              Thêm khoản tiết kiệm
            </Button>
          </>
        )}
        {view?.screen === 'saving-new' && (
          <FinanceForm
            label="Tạo khoản tiết kiệm"
            pending={pending}
            error={error}
            onSubmit={(form) =>
              void commit({
                op: 'account',
                name: text(form, 'name'),
                kind: 'savings',
                start: formDate(form),
                initial: text(form, 'amount'),
                archive: false,
              })
            }
          >
            <label>
              Tên khoản tiết kiệm
              <input
                name="name"
                autoComplete="off"
                maxLength={48}
                placeholder="Ví dụ Quỹ dự phòng"
                required
              />
            </label>
            <Dates date={today} max={today} label="Ngày bắt đầu theo dõi" />
            <Amount value="0" label="Số dư ban đầu (đ)" />
            <small>
              Số dư đã có khi bắt đầu theo dõi. Khoản tiền mới gửi sẽ ghi qua “Gửi gốc”.
            </small>
          </FinanceForm>
        )}
        {view?.screen === 'saving-move' && selectedSaving && (
          <FinanceForm
            key={view.accountId + view.operation}
            label="Lưu giao dịch"
            pending={pending}
            error={error}
            onSubmit={(form) => {
              const other = text(form, 'account');
              const withdraw = view.operation === 'withdraw';
              const interest = view.operation === 'interest';
              const line = blank(
                formDate(form),
                withdraw ? selectedSaving.id : other,
                interest ? 'interest' : 'transfer',
                interest ? '' : withdraw ? other : selectedSaving.id,
              );
              void commit({
                op: 'save',
                line: {
                  ...line,
                  amount: text(form, 'amount'),
                  note: text(form, 'note'),
                  title: savingsLabels[view.operation] + ' · ' + selectedSaving.name,
                  savings: interest ? selectedSaving.id : undefined,
                },
              });
            }}
          >
            <p>
              <b>{selectedSaving.name}</b> · Số dư {vnd(selectedSaving.balance)}
            </p>
            <Dates date={date} min={start} max={date} />
            <AccountSelect
              label={view.operation === 'deposit' ? 'Chuyển từ tài khoản' : 'Nhận vào tài khoản'}
              options={view.operation === 'interest' ? [selectedSaving, ...liquid] : liquid}
            />
            <Amount />
            <Note />
            <small>
              {view.operation === 'interest'
                ? 'Chỉ ghi số lãi bạn đã nhận.'
                : 'Tiền chuyển giữa tài khoản và sổ tiết kiệm, ngoài tổng thu chi.'}
            </small>
          </FinanceForm>
        )}
        {view?.screen === 'debts' && (
          <>
            {error && <p role="alert">{error}</p>}
            {!book.debts.length && (
              <p className="my-4 text-muted-foreground">
                Thêm khoản phải thu hoặc phải trả để ghi nhận dư gốc và từng lần thanh toán.
              </p>
            )}
            {(['payable', 'receivable'] as const).map((direction) => {
              const list = direction === 'payable' ? payables : receivables;
              if (!list.length) return null;
              return (
                <section key={direction} className="finance-debt-group">
                  <h3>
                    {directionNames[direction]} <b>{vnd(units(list))}</b>
                  </h3>
                  {list.map((debt) => (
                    <article className="finance-item" key={debt.id}>
                      <div className="finance-item-title">
                        <h3>{debt.counterparty}</h3>
                        <strong>{debt.balance === 0 ? 'Đã tất toán' : vnd(debt.balance)}</strong>
                      </div>
                      <small className="text-muted-foreground">
                        Gốc theo dõi {vnd(debt.principal)} ·{' '}
                        {direction === 'payable' ? 'Đã trả' : 'Đã thu'} {vnd(debt.paid)}
                      </small>
                      {debt.note && <p className="text-sm break-words">{debt.note}</p>}
                      <div className="finance-buttons">
                        <Button
                          type="button"
                          disabled={pending || !activeAccounts.length || debt.balance <= 0}
                          onClick={() => open({ screen: 'debt-move', debtId: debt.id })}
                        >
                          {direction === 'payable' ? 'Trả gốc' : 'Thu gốc'}
                        </Button>
                      </div>
                      <details>
                        <summary>Lịch sử</summary>
                        <History
                          accounts={accountNames}
                          rows={book.financeHistory.filter((r) => r.debt === debt.id)}
                          renderAction={(row) =>
                            row.period === period ? (
                              <span className="finance-history-actions">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={pending}
                                  onClick={() =>
                                    open({ screen: 'debt-move', debtId: debt.id, row })
                                  }
                                >
                                  Sửa
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={pending}
                                  onClick={() => void cancel(row)}
                                >
                                  Hủy
                                </Button>
                              </span>
                            ) : (
                              <small>Mở kỳ của giao dịch để sửa</small>
                            )
                          }
                        />
                      </details>
                    </article>
                  ))}
                </section>
              );
            })}
            <Button type="button" className="mt-4" onClick={() => open({ screen: 'debt-new' })}>
              <Plus />
              Thêm khoản công nợ
            </Button>
          </>
        )}
        {view?.screen === 'debt-new' && (
          <NewDebt
            accounts={activeAccounts}
            start={start}
            date={date}
            today={today}
            pending={pending}
            error={error}
            commit={commit}
          />
        )}
        {view?.screen === 'debt-move' && selectedDebt && (
          <FinanceForm
            key={view.row?.id ?? selectedDebt.id}
            pending={pending}
            error={error}
            label="Lưu giao dịch"
            onSubmit={(form) =>
              void commit({
                op: 'debt-entry',
                debt: selectedDebt.id,
                id: view.row?.id,
                revision: view.row?.revision,
                date: formDate(form),
                amount: text(form, 'amount'),
                account: text(form, 'account'),
                note: text(form, 'note'),
              })
            }
          >
            <p>
              <b>{selectedDebt.counterparty}</b> · Dư gốc {vnd(selectedDebt.balance)}
            </p>
            <Dates date={view.row?.date ?? date} min={start} max={date} />
            <AccountSelect
              label={
                (view.row && isDebtMovementIn(view.row)) ||
                (!view.row && selectedDebt.direction === 'receivable')
                  ? 'Nhận vào tài khoản'
                  : 'Chi từ tài khoản'
              }
              options={book.accounts.filter((a) => !a.archived || a.id === view.row?.account)}
              value={view.row?.account}
            />
            <Amount value={view.row ? String(view.row.amount) : ''} />
            <Note value={view.row?.note} />
            {!view.row && <small>Có thể nhập một phần hoặc toàn bộ dư gốc còn lại.</small>}
          </FinanceForm>
        )}
      </ResponsiveDialog>
    </>
  );
}

function isDebtMovementIn(row: Row) {
  return row.kind === 'borrow' || row.kind === 'collect_principal';
}

function NewDebt({
  accounts,
  start,
  date,
  today,
  pending,
  error,
  commit,
}: {
  accounts: Account[];
  start: string;
  date: string;
  today: string;
  pending: boolean;
  error: string;
  commit: (change: Change) => Promise<void>;
}) {
  const [mode, setMode] = useState<'opening' | 'new'>('opening');
  const [direction, setDirection] = useState<DebtDirection>('payable');
  const cash = mode === 'new';
  return (
    <FinanceForm
      label="Tạo khoản nợ"
      pending={pending}
      error={error}
      onSubmit={(form) =>
        void commit({
          op: 'debt',
          counterparty: text(form, 'party'),
          direction,
          mode,
          date: formDate(form),
          amount: text(form, 'amount'),
          account: text(form, 'account'),
          note: text(form, 'note'),
        })
      }
    >
      <label>
        Đối tác
        <input
          name="party"
          autoComplete="off"
          required
          maxLength={100}
          placeholder="Tên người hoặc đơn vị"
        />
      </label>
      <label>
        Chiều công nợ
        <select value={direction} onChange={(e) => setDirection(e.target.value as DebtDirection)}>
          <option value="payable">Phải trả · Tôi đi vay</option>
          <option value="receivable">Phải thu · Tôi cho vay</option>
        </select>
      </label>
      <label>
        Cách bắt đầu
        <select value={mode} onChange={(e) => setMode(e.target.value as 'opening' | 'new')}>
          <option value="opening">Dư nợ đã có</option>
          <option value="new" disabled={!accounts.length}>
            Phát sinh khoản mới
          </option>
        </select>
      </label>
      <Dates
        key={mode}
        date={cash ? date : today}
        max={cash ? date : today}
        min={cash ? start : undefined}
        label={cash ? 'Ngày giải ngân' : 'Ngày bắt đầu theo dõi'}
      />
      <Amount label={cash ? 'Số tiền giải ngân (đ)' : 'Số gốc còn nợ (đ)'} />
      {cash && (
        <AccountSelect
          options={accounts}
          label={direction === 'payable' ? 'Nhận vào tài khoản' : 'Chuyển từ tài khoản'}
        />
      )}
      <Note />
      <small>
        {cash
          ? 'Khoản giải ngân cập nhật số dư tài khoản cùng lúc với dư nợ.'
          : 'Chỉ ghi số gốc còn lại. Số dư các tài khoản giữ nguyên.'}
      </small>
    </FinanceForm>
  );
}
