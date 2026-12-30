'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ClipboardList, Link2, Pencil, Plus, Unlink, X } from 'lucide-react';
import { type Book, type Change, type Row, summarizePlans } from '@/lib/book';
import { dateLabel, vnd } from '@/lib/period';
import { Button } from './ui/button';

type View = { screen: 'list' | 'new' } | { screen: 'edit' | 'link'; id: string };

type Props = {
  book: Book;
  month: string;
  liquid: number | null;
  pending: boolean;
  error: string;
  clearError: () => void;
  save: (change: Change) => Promise<boolean>;
};

const text = (form: FormData, key: string) => String(form.get(key) ?? '');

function Totals({ values }: { values: Array<[string, number]> }) {
  return (
    <dl className="plan-numbers">
      {values.map(([label, amount]) => (
        <div
          key={label}
          className={label === 'Vượt dự tính' && amount > 0 ? 'plan-over' : undefined}
        >
          <dt>{label}</dt>
          <dd>{vnd(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

function PlanForm({
  children,
  pending,
  label,
  submit,
}: {
  children: ReactNode;
  pending: boolean;
  label: string;
  submit: (form: FormData) => void;
}) {
  return (
    <form
      className="finance-form"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!pending) submit(new FormData(e.currentTarget));
      }}
    >
      <fieldset disabled={pending}>{children}</fieldset>
      <Button className="mt-3 h-10 w-full" disabled={pending}>
        {pending ? 'Đang lưu…' : label}
      </Button>
    </form>
  );
}

export function PlannedExpenses({ book, month, liquid, pending, error, clearError, save }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>({ screen: 'list' });
  const { items, totals, unlinked } = summarizePlans(book.plans, book.entries);
  const available = liquid === null ? null : liquid - totals.remaining;
  const accounts = new Map(book.accounts.map((a) => [a.id, a.name]));
  const plan = 'id' in view ? items.find((item) => item.id === view.id) : undefined;
  const monthText = month.split('-').reverse().join('/');
  const title =
    view.screen === 'new'
      ? 'Thêm dự tính'
      : view.screen === 'edit'
        ? 'Sửa dự tính'
        : view.screen === 'link'
          ? 'Liên kết khoản chi'
          : 'Dự tính chi · ' + monthText;

  function show(next: View) {
    clearError();
    setView(next);
  }
  async function commit(change: Change) {
    if (await save(change)) show({ screen: 'list' });
  }
  function link(row: Row, plan: string | null) {
    void commit({ op: 'link-plan', id: row.id, revision: row.revision, plan });
  }

  return (
    <>
      <button
        className="finance-summary plan-summary"
        type="button"
        aria-haspopup="dialog"
        disabled={pending}
        onClick={() => {
          show({ screen: 'list' });
          dialog.current?.showModal();
        }}
      >
        <ClipboardList size={21} aria-hidden="true" />
        <span>
          <span>Dự tính chi</span>
          <b>Còn {vnd(totals.remaining)}</b>
        </span>
      </button>

      <dialog
        ref={dialog}
        className="book-dialog finance-dialog plan-dialog"
        aria-labelledby="plan-title"
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className="finance-heading">
          {view.screen !== 'list' && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Quay lại"
              disabled={pending}
              onClick={() => show({ screen: 'list' })}
            >
              <ArrowLeft />
            </Button>
          )}
          <h2 id="plan-title">{title}</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Đóng"
            disabled={pending}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </Button>
        </div>
        {error && (
          <p className="mt-3" role="alert">
            {error}
          </p>
        )}
        {view.screen === 'list' && (
          <>
            <Totals
              values={[
                ['Dự tính', totals.planned],
                ['Đã chi', totals.paid],
                ['Còn lại', totals.remaining],
                ['Vượt dự tính', totals.over],
              ]}
            />
            <div className="plan-available">
              <p>
                Số có thể chi theo bảng{' '}
                <strong className={available !== null && available < 0 ? 'plan-over' : ''}>
                  {vnd(available)}
                </strong>
              </p>
              <small>
                {available === null
                  ? 'Nhập lưu động đầu kỳ để tính.'
                  : 'Số còn lại theo bảng trừ phần dự tính chưa chi.'}
              </small>
            </div>
            {!items.length && (
              <p className="my-4 text-muted-foreground">Kỳ này chưa có khoản dự tính.</p>
            )}
            {items.map((item) => (
              <article className="finance-item" key={item.id}>
                <div className="finance-item-title">
                  <h3>{item.title}</h3>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={'Sửa ' + item.title}
                    type="button"
                    disabled={pending}
                    onClick={() => show({ screen: 'edit', id: item.id })}
                  >
                    <Pencil />
                  </Button>
                </div>
                {item.note && <p className="text-sm break-words">{item.note}</p>}
                <Totals
                  values={[
                    ['Dự tính', item.amount],
                    ['Đã chi', item.paid],
                    ['Còn lại', item.remaining],
                    ...(item.over ? [['Vượt dự tính', item.over] as [string, number]] : []),
                  ]}
                />
                {item.entries.length > 0 && (
                  <details>
                    <summary>{item.entries.length} khoản chi đã liên kết</summary>
                    <ul className="finance-history">
                      {item.entries.map((row) => (
                        <li key={row.id}>
                          <div>
                            <b>{row.title}</b>
                            <small>
                              {dateLabel(row.date)} ·{' '}
                              {accounts.get(row.account) ?? 'Tài khoản đã lưu'}
                            </small>
                          </div>
                          <div className="text-right">
                            <b>{vnd(row.amount)}</b>
                            <Button
                              className="ml-auto mt-1"
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={pending}
                              onClick={() => link(row, null)}
                              aria-label={'Gỡ liên kết ' + row.title}
                            >
                              <Unlink /> Gỡ liên kết
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="finance-buttons">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending || unlinked.length === 0}
                    onClick={() => show({ screen: 'link', id: item.id })}
                  >
                    <Link2 />
                    Liên kết khoản chi
                  </Button>
                  {!item.entries.length && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => {
                        if (confirm('Hủy dự tính “' + item.title + '”?')) {
                          void commit({ op: 'cancel-plan', id: item.id, revision: item.revision });
                        }
                      }}
                    >
                      Hủy dự tính
                    </Button>
                  )}
                </div>
                {!unlinked.length && (
                  <small className="mt-1 block text-muted-foreground">
                    Kỳ này không có khoản chi chưa liên kết.
                  </small>
                )}
              </article>
            ))}
            <Button
              type="button"
              className="mt-4"
              disabled={pending}
              onClick={() => show({ screen: 'new' })}
            >
              <Plus />
              Thêm dự tính
            </Button>
          </>
        )}

        {(view.screen === 'new' || (view.screen === 'edit' && plan)) && (
          <PlanForm
            key={plan?.id ?? 'new'}
            label="Lưu dự tính"
            pending={pending}
            submit={(form) =>
              void commit({
                op: 'plan',
                id: plan?.id,
                revision: plan?.revision,
                title: text(form, 'title'),
                amount: text(form, 'amount'),
                note: text(form, 'note'),
              })
            }
          >
            <label>
              Tên dự tính
              <input
                name="title"
                placeholder="Ví dụ Tiền điện"
                maxLength={120}
                defaultValue={plan?.title}
                required
              />
            </label>
            <label>
              Số tiền dự tính (đ)
              <input
                name="amount"
                inputMode="numeric"
                placeholder="Ví dụ 800.000"
                maxLength={22}
                defaultValue={plan?.amount.toLocaleString('vi-VN')}
                required
              />
            </label>
            <label>
              Ghi chú
              <input name="note" placeholder="Tùy chọn" maxLength={500} defaultValue={plan?.note} />
            </label>
          </PlanForm>
        )}

        {view.screen === 'link' && plan && (
          <PlanForm
            key={'link-' + plan.id}
            label="Lưu liên kết"
            pending={pending}
            submit={(form) => {
              const row = unlinked.find((entry) => entry.id === text(form, 'entry'));
              if (row) link(row, plan.id);
            }}
          >
            <p>
              <b>{plan.title}</b> · Còn {vnd(plan.remaining)}
            </p>
            <label>
              Khoản chi thực tế
              <select name="entry" defaultValue="" required>
                <option value="" disabled>
                  Chọn khoản chi cùng kỳ
                </option>
                {unlinked.map((row) => (
                  <option key={row.id} value={row.id}>
                    {dateLabel(row.date)} · {row.title} · {vnd(row.amount)}
                  </option>
                ))}
              </select>
            </label>
          </PlanForm>
        )}
      </dialog>
    </>
  );
}
