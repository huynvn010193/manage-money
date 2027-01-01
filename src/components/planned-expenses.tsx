'use client';

import { useImperativeHandle, useState, type ChangeEvent, type FormEvent, type ReactNode, type Ref } from 'react';
import { ArrowLeft, ClipboardList, Ellipsis, Link2, Pencil, Plus, Trash2, Unlink, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import type { BookPage, Change, Row } from '@/lib/book';
import { dateLabel, formatVndInput, vnd } from '@/lib/period';
import { DateInput } from './date-input';
import { Button } from './ui/button';
import { ResponsiveDialog } from './ui/responsive-dialog';
import { useSheetConfirmation } from './ui/use-sheet-confirmation';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

type View = { screen: 'list' | 'new' } | { screen: 'edit' | 'link'; id: string };

type Props = {
  openRef?: Ref<() => void>;
  book: BookPage;
  month: string;
  liquid: number | null;
  pending: boolean;
  error: string;
  clearError: () => void;
  save: (change: Change) => Promise<boolean>;
};

const text = (form: FormData, key: string) => String(form.get(key) ?? '');

function formatPlanAmount(event: ChangeEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const { data, inputType, isComposing } = event.nativeEvent as InputEvent;
  if (isComposing || data?.includes('.')) return;

  const raw = input.value;
  const formatted = formatVndInput(raw);
  if (formatted === raw) return;

  let remainingDigits = raw.slice(0, input.selectionStart ?? raw.length).replaceAll('.', '').length;
  let caret = 0;
  while (remainingDigits > 0 && caret < formatted.length) {
    if (formatted[caret] !== '.') remainingDigits--;
    caret++;
  }
  if (inputType === 'deleteContentForward' && formatted[caret] === '.') caret++;
  input.value = formatted;
  input.setSelectionRange(caret, caret);
}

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

function PlanDates({ label, dates }: { label: string; dates: string[] }) {
  const uniqueDates = [...new Set(dates)];

  return (
    <div className="mt-1 text-xs font-normal text-muted-foreground">
      <span className="sr-only">{label}{' '}</span>
      {uniqueDates.length ? uniqueDates.map((date) => (
        <time key={date} dateTime={date} className="block whitespace-nowrap">
          {dateLabel(date)}
        </time>
      )) : <span>—</span>}
    </div>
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

export function PlannedExpenses({ openRef, book, month, liquid, pending, error, clearError, save }: Props) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const { confirm, confirmation } = useSheetConfirmation();
  const [view, setView] = useState<View>({ screen: 'list' });
  const { items, totals, unlinked } = book.planView;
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
  function open() {
    show({ screen: 'list' });
    dialog?.showModal();
  }
  useImperativeHandle(openRef, () => open);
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
        onClick={open}
      >
        <ClipboardList size={21} aria-hidden="true" />
        <span>
          <span>Dự tính chi</span>
          <b>Còn {vnd(totals.remaining)}</b>
        </span>
      </button>

      <ResponsiveDialog
        ref={setDialog}
        className="book-dialog finance-dialog plan-dialog"
        data-view={view.screen}
        aria-labelledby="plan-title"
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className="finance-heading mobile-dialog-heading">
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
            onClick={() => dialog?.close()}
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
            <Button
              type="button"
              className="mt-4 mb-2 ml-auto flex"
              disabled={pending}
              onClick={() => show({ screen: 'new' })}
            >
              <Plus />
              Thêm dự tính
            </Button>
            {items.length ? (
              <div className="overflow-hidden rounded-lg border border-border">
                <Table className="plan-table" role="table" aria-label="Các khoản dự tính">
                  <TableHeader className="bg-muted" role="rowgroup">
                    <TableRow role="row">
                      <TableHead scope="col" className="plan-description">
                        Khoản dự tính
                      </TableHead>
                      <TableHead scope="col" className="plan-amount">
                        Dự tính (đ)
                      </TableHead>
                      <TableHead scope="col" className="plan-amount">
                        Đã chi (đ)
                      </TableHead>
                      <TableHead scope="col" className="plan-amount">
                        Còn lại (đ)
                      </TableHead>
                      <TableHead scope="col" className="plan-actions">
                        <span className="sr-only">Thao tác</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody role="rowgroup">
                    {items.map((item) => (
                      <TableRow key={item.id} role="row">
                        <TableHead scope="row" className="plan-description">
                          <span className="font-semibold">{item.title}</span>
                          {item.note && (
                            <p className="mt-1 text-xs text-muted-foreground">{item.note}</p>
                          )}
                          {item.entries.length > 0 && (
                            <details className="mt-1 font-normal">
                              <summary className="cursor-pointer text-xs text-primary">
                                {item.entries.length} khoản chi đã liên kết
                              </summary>
                              <ul className="finance-history text-xs">
                                {item.entries.map((row) => (
                                  <li key={row.id}>
                                    <div>
                                      <b>{row.title}</b>
                                      <small>
                                        {dateLabel(row.date)} ·{' '}
                                        {accounts.get(row.account) ?? 'Tài khoản đã lưu'}
                                      </small>
                                    </div>
                                    <div>
                                      <b>{vnd(row.amount)}</b>
                                      <Button
                                        className="ml-1"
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
                        </TableHead>
                        <TableCell className="plan-amount">
                          <span>{item.amount.toLocaleString('vi-VN')}</span>
                          <PlanDates label="Ngày dự tính" dates={item.date ? [item.date] : []} />
                        </TableCell>
                        <TableCell className="plan-amount">
                          <span>{item.paid.toLocaleString('vi-VN')}</span>
                          <PlanDates label="Ngày đã chi" dates={item.entries.map((entry) => entry.date)} />
                        </TableCell>
                        <TableCell className="plan-amount font-semibold">
                          {item.remaining.toLocaleString('vi-VN')}
                          {item.over > 0 && (
                            <small className="plan-over block text-xs font-medium">
                              Vượt {vnd(item.over)}
                            </small>
                          )}
                        </TableCell>
                        <TableCell className="plan-actions">
                          <DropdownMenu.Root modal={false}>
                            <DropdownMenu.Trigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-11 sm:size-8"
                                aria-label={'Thao tác ' + item.title}
                                disabled={pending}
                              >
                                <Ellipsis />
                              </Button>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal container={dialog}>
                              <DropdownMenu.Content
                                className="plan-menu"
                                align="end"
                                sideOffset={4}
                                collisionBoundary={dialog}
                              >
                                <DropdownMenu.Item
                                  onSelect={() => show({ screen: 'edit', id: item.id })}
                                >
                                  <Pencil /> Sửa dự tính
                                </DropdownMenu.Item>
                                <DropdownMenu.Item
                                  disabled={!unlinked.length}
                                  onSelect={() => show({ screen: 'link', id: item.id })}
                                >
                                  <Link2 /> Liên kết khoản chi
                                </DropdownMenu.Item>
                                {item.paid === 0 && (
                                  <DropdownMenu.Item
                                    className="text-destructive"
                                    onSelect={async () => {
                                      if (await confirm('Hủy dự tính “' + item.title + '”?', 'Hủy dự tính')) {
                                        void commit({
                                          op: 'cancel-plan',
                                          id: item.id,
                                          revision: item.revision,
                                        });
                                      }
                                    }}
                                  >
                                    <Trash2 /> Hủy dự tính
                                  </DropdownMenu.Item>
                                )}
                              </DropdownMenu.Content>
                            </DropdownMenu.Portal>
                          </DropdownMenu.Root>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="py-4 text-sm text-muted-foreground">Kỳ này chưa có khoản dự tính.</p>
            )}
            {!!items.length && !unlinked.length && (
              <p className="mt-2 text-xs text-muted-foreground">Kỳ này không có khoản chi chưa liên kết.</p>
            )}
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
                date: text(form, 'date'),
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
                onChange={formatPlanAmount}
                required
              />
            </label>
            <DateInput label="Ngày dự tính (tùy chọn)" name="date" defaultValue={plan?.date} />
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
      </ResponsiveDialog>
      {confirmation}
    </>
  );
}
