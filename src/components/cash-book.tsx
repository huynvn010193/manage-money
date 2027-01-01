'use client';

import { Fragment, useId, useRef, useState, useLayoutEffect, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';
import { Check, ChevronDown, ListFilter, LockKeyhole, Plus, Search, Star, Trash2, Undo2, X, Pencil } from 'lucide-react';
import { unlockSavings, writeBook } from '@/app/actions';
import {
  type BookPage,
  type Change,
  type Row,
  type Line,
  type Field,
  blank,
  flexibleJournalDate,
  isDebtKind,
  transactionLabels,
  parseLine,
  InputError,
  summarize,
} from '@/lib/book';
import { dateLabel, vnd } from '@/lib/period';
import { Button } from './ui/button';
import { Table, TableBody, TableRow, TableHead, TableCell, TableHeader } from './ui/table';
import { EntryFields, fields, labels } from './entry-fields';
import { Accounts, Opening } from './book-forms';
import { Finance, type FinanceView } from './finance';
import { PlannedExpenses } from './planned-expenses';
import { Reconciliation } from './reconciliation';
import { PeriodReports } from './period-reports';
import { MobileJournal, MobileNavigation, MobileOverview } from './mobile-cash-book';

type Props = {
  initial: BookPage;
  period: string;
  month: string;
  today: string;
  start: string;
  end?: string;
  filter: '' | 'income' | 'expense';
  mobileActions?: ReactNode;
};
const mobileQuery = '(max-width: 740px)';
function subscribeMobile(onChange: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
const isMobileViewport = () => window.matchMedia(mobileQuery).matches;
const isServerMobileViewport = () => false;

const money = (n: number) => n.toLocaleString('vi-VN');
function editable(row: Row): Line {
  const { title, date, kind, account, destination, group, note, savings, highlighted } = row;
  if (isDebtKind(kind)) throw new Error('Use the debt form to edit principal movements.');
  return {
    title,
    date,
    kind,
    account,
    destination,
    group,
    note,
    savings,
    highlighted,
    amount: money(row.amount),
  };
}
const NEW = 'new';
type Focus = { id: string; field: Field };
type Edit = { line: Line; revision: number };

export function CashBook({ initial, period, month, today, start, end, filter, mobileActions }: Props) {
  const [book, setBook] = useState(initial);
  const [serverBook, setServerBook] = useState(initial);
  const { accounts, entries, opening } = book;
  const active = accounts.filter((a) => !a.archived);
  const current = end ?? today;
  const [draft, setDraft] = useState(() => blank(current, active[0]?.id ?? ''));
  // Keep the row in place while the user edits its date.
  const [draftDay, setDraftDay] = useState(current);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [search, setSearch] = useState('');
  const [account, setAccount] = useState('');
  const [type, setType] = useState<string>(filter);
  const isPhone = useSyncExternalStore(subscribeMobile, isMobileViewport, isServerMobileViewport);
  const [mobileControls, setMobileControls] = useState<'search' | 'filter' | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const controlsId = useId();
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState<Field>();
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const [focus, setFocus] = useState<Focus | null>(null);
  const retry = useRef(new Map<string, string>());
  const dialog = useRef<HTMLDialogElement>(null);
  const sheetDrag = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const moreDialog = useRef<HTMLDialogElement>(null);
  const accountsDialog = useRef<() => void>(null);
  const plansDialog = useRef<() => void>(null);
  const reconciliationDialog = useRef<() => void>(null);
  const reportsDialog = useRef<() => void>(null);
  const [mobileRow, setMobileRow] = useState<Row | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const toolsId = useId();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [finance, setFinance] = useState<FinanceView | null>(null);
  const [savingsToken, setSavingsToken] = useState<string>();
  const hasDraft = Boolean(draft.title || draft.amount || draft.note || draft.group || draft.highlighted);
  if (serverBook !== initial) {
    setServerBook(initial);
    setBook(initial);
    setSavingsToken(undefined);
    if (finance?.screen.startsWith('saving')) setFinance(null);
  }

  const { income, expense } = book.totals;
  const liquid = opening === null ? null : opening + income - expense;
  const measurement = book.latestReconciliation;
  const reconciled = measurement?.stale ? null : measurement;
  const summary = [
    ['Lưu động đầu kỳ', opening],
    ['Thu thêm', income],
    [
      entries.some((row) => row.kind === 'expense' && row.date > today)
        ? 'Chi đã ghi cả kỳ'
        : 'Đã chi cả kỳ',
      expense,
    ],
    ['Còn lại theo bảng', liquid],
    ['Thực tế', reconciled?.actual ?? null],
    ['Chênh lệch', reconciled?.difference ?? null],
  ] as const;
  const filtered = entries.filter(
    (row) =>
      (!type ||
        row.kind === type ||
        (type === 'income' && row.kind === 'interest') ||
        (type === 'debt' && isDebtKind(row.kind))) &&
      (!account || row.account === account || row.destination === account) &&
      [row.title, row.note, row.group]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  const days = Map.groupBy(filtered, (row) => row.date);
  const hasAccounts = active.length > 0;
  const sheetDates = [...days.keys()];
  if (hasAccounts && !days.has(draftDay)) {
    sheetDates.push(draftDay);
    sheetDates.sort((a, b) => b.localeCompare(a));
  }
  const showDailyExpense = type !== 'income' && type !== 'transfer' && type !== 'debt';
  const groups = (kind: string) => [
    ...new Set(
      entries
        .filter((r) =>
          kind === 'expense' ? r.kind === 'expense' : r.kind === 'income' || r.kind === 'interest',
        )
        .map((r) => r.group)
        .filter(Boolean),
    ),
  ];
  const numbers = new Map(filtered.map((row, i) => [row.id, i + 1]));
  function flexibleDate(line: Line) {
    const account = accounts.find((item) => item.id === line.account);
    const destination =
      line.kind === 'transfer' ? accounts.find((item) => item.id === line.destination) : undefined;
    return flexibleJournalDate(line.kind, account?.kind, destination?.kind);
  }
  function target(id: string, field: Field) {
    setFocus({ id, field });
  }
  useLayoutEffect(() => {
    if (!focus) return;
    const root = dialog.current?.open
      ? dialog.current
      : grid.current?.querySelector('[data-row="' + focus.id + '"]');
    const el = root?.querySelector<HTMLInputElement | HTMLSelectElement>(
      '[data-field="' + focus.field + '"]',
    );
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (el instanceof HTMLInputElement && el.type !== 'date') el.select();
  }, [focus]);
  useLayoutEffect(() => {
    if (isPhone && mobileControls === 'search') searchInput.current?.focus();
  }, [isPhone, mobileControls]);
  useLayoutEffect(() => {
    const modal = dialog.current;
    const viewport = window.visualViewport;
    if (!isPhone || !modal || !viewport) return;

    const fitSheet = () => {
      const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      modal.style.setProperty('--entry-sheet-bottom', `${bottom}px`);
      modal.style.setProperty('--entry-sheet-height', `${viewport.height}px`);
    };
    fitSheet();
    viewport.addEventListener('resize', fitSheet);
    viewport.addEventListener('scroll', fitSheet);
    return () => {
      viewport.removeEventListener('resize', fitSheet);
      viewport.removeEventListener('scroll', fitSheet);
    };
  }, [isPhone]);

  async function save(change: Change, onError?: (field?: Field) => void) {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setError('');
    setInvalid(undefined);
    setStatus('Đang lưu…');
    const fingerprint = JSON.stringify(change);
    const key = retry.current.get(fingerprint) ?? crypto.randomUUID();
    retry.current.set(fingerprint, key);
    try {
      const result = await writeBook({ period, key, change }, savingsToken);
      if (!result.book) {
        setError(result.error);
        const field = 'field' in result ? result.field : undefined;
        setInvalid(field);
        onError?.(field);
        setStatus('');
        return false;
      }
      retry.current.delete(fingerprint);
      setBook(result.book);
      setStatus('Đã lưu');
      return result.book;
    } catch {
      setStatus('');
      setError('Chưa xác nhận được kết quả lưu. Kiểm tra kết nối rồi thử lại.');
      onError?.();
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function reset(id: string) {
    if (id === NEW) setDraft(blank(draft.date, draft.account, draft.kind, draft.destination));
    else
      setEdits((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    setInvalid(undefined);
    setError('');
    setStatus('');
  }
  function change(row: Row | null, next: Line) {
    if (pending) return;
    setError('');
    setInvalid(undefined);
    setStatus('Chưa lưu');
    if (row)
      setEdits((prev) => ({
        ...prev,
        [row.id]: { line: next, revision: prev[row.id]?.revision ?? row.revision },
      }));
    else setDraft(next);
  }
  function toggleExpenseHighlight(row: Row | null, line: Line) {
    const highlighted = !line.highlighted;
    if (row && !edits[row.id]) {
      void save({ op: 'highlight-expense', id: row.id, revision: row.revision, highlighted });
      return;
    }
    change(row, { ...line, highlighted });
  }
  async function commit(row: Row | null, column: Field, advance = true) {
    if (busy.current) return;
    const id = row?.id ?? NEW;
    const edit = edits[id];
    const line = row ? (edit?.line ?? editable(row)) : draft;
    const index = row ? filtered.findIndex((r) => r.id === row.id) : -1;
    const next = row ? filtered.slice(index + 1).find((r) => !isDebtKind(r.kind)) : null;
    const field = column === 'destination' && line.kind !== 'transfer' ? 'group' : column;
    const goNext = () => {
      if (!next && row && hasAccounts && !hasDraft) {
        const account = active.find((a) => a.id === line.account) ?? active[0];
        setDraft(blank(line.date, account.id, line.kind, line.destination));
        setDraftDay(line.date);
      }
      const nextKind = next?.kind ?? (hasDraft ? draft.kind : line.kind);
      const col =
        field === 'group' || field === 'destination'
          ? nextKind === 'transfer'
            ? 'destination'
            : 'group'
          : field;
      target(next?.id ?? NEW, col);
    };
    if (row && !edit) {
      if (advance) goNext();
      return;
    }
    try {
      parseLine(line);
      if (!flexibleDate(line) && (line.date < start || line.date > current))
        throw new InputError('Ngày nằm ngoài kỳ đang xem.', 'date');
    } catch (e) {
      if (e instanceof InputError) {
        setError(e.message);
        setInvalid(e.field);
        target(id, e.field ?? field);
        setStatus('');
        return;
      }
      throw e;
    }
    const result = await save(
      { op: 'save', id: row?.id, revision: edit?.revision, line },
      (failed) => target(id, failed ?? field),
    );
    if (!result) return;
    if (row) {
      setEdits((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      if (advance) goNext();
    } else {
      setDraft(blank(line.date, line.account, line.kind, line.destination));
      setDraftDay(line.date);
      if (advance) target(NEW, field);
    }
    if (dialog.current?.open) dialog.current.close();
  }

  async function cancel(row: Row) {
    if (!confirm('Hủy giao dịch “' + row.title + '” (' + vnd(row.amount) + ')?')) return;
    if (await save({ op: 'void', id: row.id, revision: row.revision })) {
      reset(row.id);
      setStatus('Đã hủy giao dịch');
      dialog.current?.close();
    }
  }

  function startSheetDrag(event: PointerEvent<HTMLDivElement>) {
    if (!isPhone || mobileRow || busy.current || event.pointerType !== 'touch' || !event.isPrimary) return;
    if (event.target instanceof Element && event.target.closest('button')) return;

    sheetDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    dialog.current?.setAttribute('data-dragging', '');
  }

  function moveSheetDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = sheetDrag.current;
    if (drag?.pointerId !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - drag.y);
    dialog.current?.style.setProperty('--entry-sheet-drag', `${distance}px`);
  }

  function resetSheetDrag() {
    sheetDrag.current = null;
    dialog.current?.removeAttribute('data-dragging');
    dialog.current?.style.removeProperty('--entry-sheet-drag');
  }

  function endSheetDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = sheetDrag.current;
    if (drag?.pointerId !== event.pointerId) return;

    const distance = event.clientY - drag.y;
    if (event.type === 'pointerup' && distance >= 80 && distance > Math.abs(event.clientX - drag.x) && !busy.current) {
      dialog.current?.close();
    }
    resetSheetDrag();
  }

  function openPhone(row: Row | null) {
    if (row && isDebtKind(row.kind)) {
      openDebtRow(row);
      return;
    }
    setMobileRow(row);
    setError('');
    setInvalid(undefined);
    dialog.current?.showModal();
    if (row) target(row.id, 'title');
  }
  function openFinance(view: FinanceView | null) {
    setError('');
    setInvalid(undefined);
    setFinance(view);
  }
  async function openSavings(pin: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const result = await unlockSavings(period, pin);
      if (!result.data) {
        setError(result.error);
        return;
      }
      setSavingsToken(result.data.token);
      setBook(result.data.book);
      openFinance({ screen: 'savings' });
    } catch {
      setError('Chưa mở khóa được Tiết kiệm. Hãy thử lại.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  function openDebtRow(row: Row) {
    if (row.debt) openFinance({ screen: 'debt-move', debtId: row.debt, row });
  }
  function inputProps(row: Row | null) {
    const edit = row ? edits[row.id] : null;
    const value = row ? (edit?.line ?? editable(row)) : draft;
    const flexible = flexibleDate(value);
    return {
      accounts,
      value,
      min: flexible ? undefined : start,
      max: flexible ? undefined : current,
      onChange: (next: Line) => change(row, next),
      error: (row?.id ?? NEW) === focus?.id ? invalid : undefined,
      pending,
    };
  }
  function lineRow(row: Row | null) {
    if (row && isDebtKind(row.kind)) {
      return (
        <TableRow key={row.id} data-row={row.id} className="finance-journal-row">
          <TableCell className="row-mark">{numbers.get(row.id)}</TableCell>
          <TableCell>{dateLabel(row.date)}</TableCell>
          <TableCell title={row.title}>{row.title}</TableCell>
          <TableCell className="text-right">{vnd(row.amount)}</TableCell>
          <TableCell>{transactionLabels[row.kind]}</TableCell>
          <TableCell title={names.get(row.account)}>{names.get(row.account)}</TableCell>
          <TableCell>Công nợ</TableCell>
          <TableCell title={row.note}>{row.note}</TableCell>
          <TableCell className="controls">
            <button
              type="button"
              aria-label="Sửa công nợ"
              title="Sửa giao dịch công nợ"
              onClick={() => openDebtRow(row)}
              disabled={pending}
            >
              <Pencil size={15} />
            </button>
          </TableCell>
        </TableRow>
      );
    }
    return (
      <SheetRow
        key={row?.id ?? NEW}
        row={row}
        edits={edits}
        fieldsProps={inputProps(row)}
        commit={commit}
        toggleExpenseHighlight={toggleExpenseHighlight}
        cancel={cancel}
        reset={reset}
        target={target}
        number={row ? (numbers.get(row.id) ?? 0) : 0}
        planName={row?.plan ? planNames.get(row.plan) : undefined}
      />
    );
  }
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const planNames = new Map(book.plans.map((plan) => [plan.id, plan.title]));
  const visibleExpense = summarize(filtered).expense;
  const hasFilter = !!(type || account || search);
  const statusMessage = error ? <p role="alert">{error}</p> : <p role="status">{status}</p>;
  const live = accounts.filter((a) => a.kind !== 'savings');
  const currentBalance = live.length ? live.reduce((sum, wallet) => sum + wallet.balance, 0) : null;
  const visibleAccounts = accounts.filter((a) => !a.archived || a.balance !== 0);
  function spentHead(date: string) {
    const title = hasFilter ? 'Chi đã lọc' : date > today ? 'Chi đã ghi ngày' : 'Đã chi ngày';
    return title + ' ' + dateLabel(date) + (date > today ? ' · Tương lai' : '');
  }
  return (
    <>
      <MobileOverview
        balance={end ? liquid : currentBalance}
        closed={!!end}
        income={income}
        expense={expense}
        pending={pending}
        onAccounts={() => accountsDialog.current?.()}
        onPlans={() => plansDialog.current?.()}
        onDebts={() => openFinance({ screen: 'debts' })}
        onReconcile={() => reconciliationDialog.current?.()}
      />
      <dl className="totals desktop-only">
        {summary.map(([title, n], i) => (
          <div key={title} className={i === 2 ? 'spent' : ''}>
            <dt>{title}</dt>
            <dd>
              {i === 0 ? (
                <Opening value={opening} pending={pending} save={async (m) => !!(await save(m))} />
              ) : (
                vnd(n)
              )}
            </dd>
            {i >= 4 && measurement && (
              <small className="report-muted">
                {measurement.stale ? 'Cần kiểm tra lại · ' : ''}
                {dateLabel(measurement.date)}
              </small>
            )}
          </div>
        ))}
      </dl>
      <div className="wallets">
        <Accounts
          openRef={accountsDialog}
          accounts={accounts}
          savingsToken={savingsToken}
          pending={pending}
          save={async (m) => {
            const result = await save(m);
            if (!result) return false;
            const first = result.accounts.find((a) => !a.archived);
            if (!result.accounts.some((a) => a.id === draft.account && !a.archived))
              setDraft({ ...draft, account: first?.id ?? '', destination: '' });
            return true;
          }}
          error={error}
          clearError={() => setError('')}
          start={start}
          today={today}
        />
        {visibleAccounts.map((a) => (
          <span key={a.id} className={a.archived ? 'archived' : ''}>
            {a.name}
            {a.archived ? ' (ngừng)' : ''} <b>{vnd(a.balance)}</b>
          </span>
        ))}
        {currentBalance !== null && (
          <span>
            Tổng lưu động <b>{vnd(currentBalance)}</b>
          </span>
        )}
      </div>
      <div className="cash-book-tools mb-4 border border-border bg-white">
        <h2 className="desktop-only">
          <Button
            type="button"
            variant="ghost"
            className="group h-11 w-full justify-between rounded-none px-3 hover:bg-transparent focus-visible:ring-inset"
            aria-expanded={toolsOpen}
            aria-controls={toolsId}
            onClick={() => setToolsOpen((open) => !open)}
          >
            Công cụ tài chính
            <ChevronDown
              className="text-muted-foreground transition-transform duration-200 group-aria-expanded:rotate-180 group-hover:text-foreground motion-reduce:transition-none"
              aria-hidden="true"
            />
          </Button>
        </h2>
        <div
          id={toolsId}
          inert={!toolsOpen && !isPhone && finance === null}
          className={
            'cash-book-tools-panel grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ' +
            (toolsOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')
          }
        >
          <div className="cash-book-tools-clip min-h-0 overflow-hidden">
            <div className="cash-book-tools-content px-3 pt-3">
              <div className="finance-overview" aria-label="Tiết kiệm, công nợ và dự tính chi">
                <Finance
                  book={book}
                  period={period}
                  start={start}
                  date={current}
                  today={today}
                  view={finance}
                  open={openFinance}
                  savingsUnlocked={!!savingsToken}
                  unlock={openSavings}
                  pending={pending}
                  error={error}
                  cancel={cancel}
                  save={async (change) => {
                    const result = await save(change);
                    if (!result) return false;
                    const first = result.accounts.find((account) => !account.archived);
                    if (!draft.account && first) setDraft({ ...draft, account: first.id });
                    return true;
                  }}
                />
                <PlannedExpenses
                  openRef={plansDialog}
                  book={book}
                  month={month}
                  liquid={liquid}
                  pending={pending}
                  error={error}
                  clearError={() => setError('')}
                  save={async (change) => !!(await save(change))}
                />
              </div>
              <div className="report-shortcuts" aria-label="Đối soát và thống kê">
                <Reconciliation
                  openRef={reconciliationDialog}
                  key={period + ':' + !!savingsToken}
                  period={period}
                  savingsToken={savingsToken}
                  start={start}
                  end={current}
                  latest={measurement}
                  pending={pending}
                  writeError={error}
                  clearError={() => setError('')}
                  save={async (change) => !!(await save(change))}
                />
                <PeriodReports
                  openRef={reportsDialog}
                  key={period + ':' + !!savingsToken}
                  period={period}
                  pending={pending}
                  savingsToken={savingsToken}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      <section
        className="ledger sheet"
        data-app-update={pending ? 'saving' : hasDraft || Object.keys(edits).length > 0 ? 'editing' : undefined}
      >
        <div className="phone-only mobile-journal-heading">
          <h2>Giao dịch</h2>
          <div className="flex items-center">
            <Button
              type="button"
              variant="ghost"
              className="size-11"
              aria-label="Tìm giao dịch"
              aria-controls={controlsId}
              aria-expanded={mobileControls === 'search'}
              data-active={!!search || mobileControls === 'search'}
              onClick={() => setMobileControls(mobileControls === 'search' ? null : 'search')}
            >
              <Search className="size-[20px]" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="size-11"
              aria-label="Lọc giao dịch"
              aria-controls={controlsId}
              aria-expanded={mobileControls === 'filter'}
              data-active={!!(type || account) || mobileControls === 'filter'}
              onClick={() => setMobileControls(mobileControls === 'filter' ? null : 'filter')}
            >
              <ListFilter className="size-[20px]" aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div id={controlsId} className="sheet-tools" data-mobile-controls={mobileControls ?? 'closed'}>
          <div className="tabs">
            {[
              ['', 'Tất cả'],
              ['income', 'Thu'],
              ['expense', 'Chi'],
              ['transfer', 'Chuyển'],
              ['debt', 'Công nợ'],
            ].map(([k, label]) => (
              <button key={k} aria-pressed={k === type} onClick={() => setType(k)}>
                {label}
              </button>
            ))}
          </div>
          <label className="find">
            <Search size={16} />
            <input
              ref={searchInput}
              aria-label="Tìm giao dịch"
              placeholder="Tìm giao dịch"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Lọc tài khoản"
            value={account}
            onChange={(e) => setAccount(e.target.value)}
          >
            <option value="">Tất cả tài khoản</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          {hasAccounts && (
            <Button className="desktop-only" onClick={() => target(NEW, 'title')}>
              <Plus />
              Thêm dòng
            </Button>
          )}
        </div>
        <div className="sheet-info" data-mobile-visible={!!(hasFilter || error || status)}>
          <span>
            {filtered.length} giao dịch{hasFilter && ' · Chi đã lọc: ' + vnd(visibleExpense)}
          </span>
          {statusMessage}
        </div>
        {['income', 'expense'].map((kind) => (
          <datalist key={kind} id={'groups-' + kind}>
            {groups(kind).map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        ))}
        <div ref={grid} className="desktop-only" aria-busy={pending}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                {fields.map((key) => (
                  <TableHead key={key} className={key === 'amount' ? 'text-right' : ''}>
                    {key === 'group' ? 'Nhóm / Nơi nhận' : labels[key]}
                  </TableHead>
                ))}
                <TableHead aria-label="Thao tác" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sheetDates.map((date) => {
                const rows = days.get(date) ?? [];
                return (
                  <Fragment key={date}>
                    {showDailyExpense && (
                      <TableRow className="subtotal">
                        <TableCell colSpan={3}>{spentHead(date)}</TableCell>
                        <TableCell className="text-right">{vnd(summarize(rows).expense)}</TableCell>
                        <TableCell colSpan={5} />
                      </TableRow>
                    )}
                    {rows.map(lineRow)}
                    {hasAccounts && date === draftDay && lineRow(null)}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <MobileJournal days={days} today={today} names={names} planNames={planNames}
          showDailyExpense={showDailyExpense} pending={pending} onEdit={openPhone} />
        {!hasAccounts && (
          <div className="empty">
            <h2>Thêm tài khoản để nhập thu chi</h2>
            <p className="desktop-only">Bấm “Tạo tài khoản” phía trên và nhập số dư ban đầu, ví dụ 0 đ cho tiền mặt.</p>
            <Button className="phone-only" onClick={() => accountsDialog.current?.()}>Tạo tài khoản</Button>
          </div>
        )}
        {!filtered.length && hasAccounts && (
          <p className="p-5 text-center text-muted-foreground">
            {hasFilter ? 'Không có giao dịch khớp bộ lọc.' : 'Chưa có giao dịch trong kỳ.'}
          </p>
        )}
        <p className="sheet-help desktop-only">
          Tab chuyển ô · Enter lưu và xuống cùng cột · Esc hủy sửa
        </p>
      </section>
      <MobileNavigation
        pending={pending}
        onAccounts={() => accountsDialog.current?.()}
        onReports={() => reportsDialog.current?.()}
        onAdd={() => hasAccounts ? openPhone(null) : accountsDialog.current?.()}
        onMore={() => moreDialog.current?.showModal()}
      />
      <dialog ref={moreDialog} className="book-dialog mobile-book-more" aria-label="Thêm công cụ">
        <div className="mb-4 flex items-center justify-between">
          <h2>Công cụ tài chính</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="Đóng" onClick={() => moreDialog.current?.close()}>
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="mobile-book-more-actions">
          <Button type="button" variant="outline" disabled={pending} onClick={() => {
            moreDialog.current?.close();
            openFinance({ screen: savingsToken ? 'savings' : 'saving-unlock' });
          }}>
            <LockKeyhole aria-hidden="true" /> Tiết kiệm
          </Button>
          {mobileActions}
        </div>
        <dl className="plan-numbers mt-4">
          {[summary[0], summary[3], summary[4], summary[5]].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {label === summary[0][0] ? (
                  <Opening value={opening} pending={pending} save={async (change) => !!(await save(change))} />
                ) : vnd(value)}
              </dd>
            </div>
          ))}
        </dl>
        {error && <p role="alert">{error}</p>}
      </dialog>
      <dialog
        ref={dialog}
        className={mobileRow ? 'book-dialog' : 'book-dialog mobile-entry-sheet'}
        aria-label="Giao dịch"
        onCancel={(e) => {
          if (pending) e.preventDefault();
        }}
        onClose={resetSheetDrag}
      >
        <div
          className="entry-dialog-heading mb-4 flex items-center justify-between"
          onPointerDown={startSheetDrag}
          onPointerMove={moveSheetDrag}
          onPointerUp={endSheetDrag}
          onPointerCancel={endSheetDrag}
          onLostPointerCapture={endSheetDrag}
        >
          <h2>{mobileRow ? 'Sửa giao dịch' : 'Thêm giao dịch'}</h2>
          <Button
            aria-label="Đóng"
            variant="ghost"
            size="icon"
            disabled={pending}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </Button>
        </div>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void commit(mobileRow, 'title', false);
          }}
        >
          <div className="entry-dialog-fields grid gap-3">
            <EntryFields {...inputProps(mobileRow)} mobile />
          </div>
          <div className="phone-submit">
            {statusMessage}
            <Button className="h-11 w-full" disabled={pending}>
              {mobileRow ? 'Lưu thay đổi' : 'Lưu'}
            </Button>
            {mobileRow && (
              <Button
                className="w-full"
                variant="ghost"
                type="button"
                disabled={pending}
                onClick={() => void cancel(mobileRow)}
              >
                Hủy giao dịch
              </Button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}

function SheetRow({
  row,
  edits,
  fieldsProps,
  commit,
  toggleExpenseHighlight,
  cancel,
  reset,
  target,
  number,
  planName,
}: {
  row: Row | null;
  edits: Record<string, Edit>;
  fieldsProps: React.ComponentProps<typeof EntryFields>;
  commit: (row: Row | null, field: Field, advance?: boolean) => Promise<void>;
  toggleExpenseHighlight: (row: Row | null, line: Line) => void;
  cancel: (row: Row) => Promise<void>;
  reset: (id: string) => void;
  target: (id: string, field: Field) => void;
  number: number;
  planName?: string;
}) {
  const id = row?.id ?? NEW;
  const editing = !!edits[id];
  const { kind, highlighted } = fieldsProps.value;
  return (
    <TableRow
      key={id}
      data-row={id}
      data-highlighted={kind === 'expense' && highlighted ? true : undefined}
      className={row ? 'saved-row' : 'draft-row'}
      title={planName ? 'Dự tính: ' + planName : undefined}
      onFocus={(e) => {
        const input = e.target;
        if (input instanceof HTMLInputElement && input.type !== 'date') input.select();
      }}
      onBlur={(e) => {
        if (
          !row ||
          !editing ||
          fieldsProps.pending ||
          e.currentTarget.contains(e.relatedTarget as Node | null)
        )
          return;
        if (e.relatedTarget instanceof Element && e.relatedTarget.closest('dialog')) return;
        const field = (e.target as HTMLElement).dataset.field as Field;
        if (field) void commit(row, field, false);
      }}
      onKeyDown={(e) => {
        const field = (e.target as HTMLElement).dataset.field as Field;
        if (!field || e.nativeEvent.isComposing || fieldsProps.pending) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          reset(id);
          target(id, field);
          return;
        }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (!e.repeat) void commit(row, field);
      }}
    >
      <TableCell className="row-mark">{row ? number : '+'}</TableCell>
      <EntryFields {...fieldsProps} />
      <TableCell className="controls">
        {kind === 'expense' && (
          <button
            type="button"
            className="expense-highlight-toggle"
            aria-label="Đánh dấu nổi bật"
            aria-pressed={Boolean(highlighted)}
            title={highlighted ? 'Bỏ đánh dấu nổi bật' : 'Đánh dấu nổi bật'}
            disabled={fieldsProps.pending}
            onClick={() => toggleExpenseHighlight(row, fieldsProps.value)}
          >
            <Star size={16} aria-hidden="true" />
          </button>
        )}
        {(!row || editing) && (
          <button
            aria-label={row ? 'Lưu thay đổi' : 'Lưu dòng mới'}
            title="Lưu dòng"
            onClick={() => void commit(row, 'title')}
          >
            <Check size={17} />
          </button>
        )}
        {row && (
          <button
            aria-label={editing ? 'Hủy sửa' : 'Hủy giao dịch'}
            title={editing ? 'Hủy sửa' : 'Hủy giao dịch'}
            onClick={() => (editing ? reset(id) : void cancel(row))}
          >
            {editing ? <Undo2 size={15} /> : <Trash2 size={15} />}
          </button>
        )}
      </TableCell>
    </TableRow>
  );
}
