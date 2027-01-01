'use client';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Wallet, Plus, Pencil, X } from 'lucide-react';
import { readAccountDeletion } from '@/app/actions';
import { accountKinds, type Account, type AccountDeletion, type Change } from '@/lib/book';
import { parseDateInput, vnd } from '@/lib/period';
import { DateInput } from './date-input';
import { Button } from './ui/button';
import { ResponsiveDialog } from './ui/responsive-dialog';
import { useSheetConfirmation } from './ui/use-sheet-confirmation';

export type Persist = (change: Change) => Promise<boolean>;
type Props = {
  openRef?: Ref<() => void>;
  accounts: Account[];
  savingsToken?: string;
  save: Persist;
  pending: boolean;
  error: string;
  clearError: () => void;
  start: string;
  today: string;
};

export function Accounts({ openRef, accounts, savingsToken, save, pending, error, clearError, start, today }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { confirm, confirmation } = useSheetConfirmation();
  const cancel = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [deletion, setDeletion] = useState<AccountDeletion | null>(null);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    if (deletion) cancel.current?.focus();
  }, [deletion]);

  async function checkDeletion(account: Account, button: HTMLButtonElement) {
    setNotice(null);
    clearError();
    setChecking(true);
    deleteButton.current = button;
    try {
      const result = await readAccountDeletion(account.id, savingsToken);
      if (result.data) setDeletion(result.data);
      else setNotice({ text: result.error, error: true });
    } catch {
      setNotice({ text: 'Chưa kiểm tra được tài khoản. Hãy thử lại.', error: true });
    } finally {
      setChecking(false);
    }
  }

  function cancelDeletion() {
    setDeletion(null);
    clearError();
    requestAnimationFrame(() => deleteButton.current?.focus());
  }

  async function confirmDeletion() {
    if (!deletion || pending) return;
    const { id, revision, voidedCount } = deletion;
    if (await save({ op: 'delete-account', id, revision, voidedCount })) {
      setDeletion(null);
      setNotice({ text: 'Đã xóa tài khoản ' + deletion.name + '.' });
      requestAnimationFrame(() =>
        dialog.current?.querySelector<HTMLButtonElement>('[aria-label="Đóng"]')?.focus(),
      );
    }
  }

  function reset(a: Account | null) {
    setSelected(a);
    setName(a?.name ?? '');
  }

  function open() {
    reset(null);
    clearError();
    setDeletion(null);
    setNotice(null);
    dialog.current?.showModal();
  }
  useImperativeHandle(openRef, () => open);

  async function update(form: FormData, archive = false) {
    if (
      archive &&
      !(await confirm('Ngừng sử dụng ' + selected?.name + '? Lịch sử giao dịch vẫn được giữ.', 'Ngừng sử dụng'))
    )
      return;
    const ok = await save({
      op: 'account',
      id: selected?.id,
      revision: selected?.revision,
      name,
      archive,
      start: parseDateInput(String(form.get('start') ?? '')) ?? '',
      initial: String(form.get('initial')),
      kind: String(form.get('kind')) as Account['kind'],
    });
    if (ok) {
      reset(null);
      dialog.current?.querySelector('form')?.reset();
      dialog.current?.close();
    }
  }
  return (
    <>
      <Button
        variant={accounts.length ? 'outline' : 'default'}
        onClick={open}
        disabled={pending}
      >
        <Wallet />
        {accounts.length
          ? 'Tài khoản (' + accounts.filter((a) => !a.archived).length + ')'
          : 'Tạo tài khoản'}
      </Button>
      <ResponsiveDialog
        ref={dialog}
        aria-label="Quản lý tài khoản"
        className="book-dialog"
        onCancel={(event) => {
          if (pending || checking || deletion) event.preventDefault();
          if (deletion && !pending) cancelDeletion();
        }}
      >
        <div className="mobile-dialog-heading flex justify-between items-center mb-4">
          <h2>{deletion ? 'Xóa tài khoản' : 'Tài khoản và số dư hiện tại'}</h2>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Đóng"
            disabled={pending || checking}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </Button>
        </div>
        {deletion && (
          <section className="archive-preview" aria-label="Xác nhận xóa tài khoản">
            <p className="break-words">
              Bạn có muốn xóa vĩnh viễn <strong>{deletion.name}</strong>
              {deletion.voidedCount > 0
                ? ' cùng ' + deletion.voidedCount + ' giao dịch đã hủy của tài khoản này?'
                : '? Tài khoản này chưa có giao dịch.'}
            </p>
            {error && (
              <p role="alert" className="mt-3">
                {error}
              </p>
            )}
            <div className="archive-actions">
              <Button
                ref={cancel}
                type="button"
                variant="outline"
                disabled={pending}
                onClick={cancelDeletion}
              >
                Hủy
              </Button>
              <Button
                type="button"
                className="archive-confirm"
                disabled={pending}
                onClick={() => void confirmDeletion()}
              >
                {pending ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
              </Button>
            </div>
          </section>
        )}
        <div hidden={!!deletion}>
          {checking && <p role="status">Đang kiểm tra tài khoản…</p>}
          {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
          {accounts.map((a) => (
            <div key={a.id} className="flex items-center gap-2 border-b border-border py-2">
              <div className="min-w-0 break-words flex-1">
                {a.name}
                <small className="block text-muted-foreground">
                  {accountKinds[a.kind]}
                  {a.archived ? ' · Đã ngừng dùng' : ''}
                </small>
              </div>
              <b>{vnd(a.balance)}</b>
              {!a.archived && (
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={pending || checking}
                  aria-label={'Sửa ' + a.name}
                  onClick={() => reset(a)}
                >
                  <Pencil />
                </Button>
              )}
              {a.archived && a.balance === 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={'Xóa tài khoản ' + a.name}
                  className="h-11 px-2 text-destructive"
                  disabled={pending || checking}
                  onClick={(event) => void checkDeletion(a, event.currentTarget)}
                >
                  Xóa tài khoản
                </Button>
              )}
            </div>
          ))}
          <form
            className="grid gap-3 mt-4"
            key={selected?.id ?? 'new'}
            onSubmit={(e) => {
              e.preventDefault();
              if (pending || checking) return;
              void update(new FormData(e.currentTarget));
            }}
          >
            <h2>{selected ? 'Đổi tên tài khoản' : 'Tạo tài khoản'}</h2>
            <label>
              Tên tài khoản
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={48}
                placeholder="Ví dụ: Ví tiền mặt"
              />
            </label>
            {!selected && (
              <>
                <label>
                  Loại tài khoản
                  <select name="kind">
                    {Object.entries(accountKinds).filter(([kind]) => savingsToken || kind !== 'savings').map(([k, t]) => (
                      <option value={k} key={k}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <DateInput label="Ngày bắt đầu" name="start" defaultValue={start} max={today} required />
                <label>
                  Số dư ban đầu (đ)
                  <input
                    name="initial"
                    inputMode="numeric"
                    defaultValue="0"
                    required
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <small>Số dư tài khoản độc lập với số lưu động đầu kỳ.</small>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <Button disabled={pending || checking}>
              {selected ? 'Lưu tên' : 'Thêm tài khoản'}
            </Button>
            {selected && (
              <>
                <Button
                  disabled={pending || checking}
                  variant="outline"
                  type="button"
                  onClick={(e) => void update(new FormData(e.currentTarget.form!), true)}
                >
                  Ngừng sử dụng
                </Button>
                <Button type="button" variant="ghost" onClick={() => reset(null)}>
                  <Plus />
                  Tạo tài khoản khác
                </Button>
              </>
            )}
          </form>
        </div>
      </ResponsiveDialog>
      {confirmation}
    </>
  );
}

export function Opening({
  value,
  save,
  pending,
}: {
  value: number | null;
  save: Persist;
  pending: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState('');
  const busy = useRef(false);
  async function commit() {
    if (busy.current || pending) return;
    busy.current = true;
    if (await save({ op: 'opening', value: raw })) setEditing(false);
    busy.current = false;
  }
  if (!editing)
    return (
      <button
        className="opening"
        onClick={() => {
          setRaw(value === null ? '' : String(value));
          setEditing(true);
        }}
        aria-label="Sửa lưu động đầu kỳ"
      >
        {value === null ? 'Nhập số dư' : vnd(value)}
        <Pencil size={13} />
      </button>
    );
  return (
    <input
      className="opening"
      inputMode="numeric"
      aria-label="Lưu động đầu kỳ"
      data-app-update={raw !== (value === null ? '' : String(value)) ? 'editing' : undefined}
      value={raw}
      autoFocus
      onFocus={(e) => e.target.select()}
      onChange={(e) => setRaw(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') void commit();
        if (e.key === 'Escape') setEditing(false);
      }}
    />
  );
}
