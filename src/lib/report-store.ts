import 'server-only';

import { Long, ObjectId, type ClientSession, type WithId } from 'mongodb';
import { database, ledger, readSnapshot } from './db';
import { flexibleJournalDate, InputError, isDebtKind, isPrincipal } from './book';
import type { Entry, Group, Obligation, PlannedExpense, Wallet } from './book-store';
import type { Period } from './ledger';
import { dateValid, openingBalance, vietnamDate } from './period';
import {
  emptySummary,
  summaryFields,
  type ArchivePreview,
  type Measurement,
  type PeriodDetail,
  type ReconcileInput,
  type ReconcileRow,
  type ReconcileView,
  type Reports,
  type Summary,
  type SummaryInput,
} from './report';

export type MeasurementDoc = {
  type: 'reconciliation';
  period_id: ObjectId;
  request_id: string;
  as_of_date: string;
  checked_at: Date;
  book: Long | null;
  rows: (Omit<ReconcileRow, 'book' | 'actual'> & {
    book: Long;
    actual: Long | null;
  })[];
};
type Doc = Period | Wallet | Obligation | Entry | Group | PlannedExpense | MeasurementDoc;
const collection = () => ledger<Doc>();
type Store = Awaited<ReturnType<typeof collection>>;

function oid(value: string) {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/.test(value))
    throw new InputError('Mã kỳ hoặc tài khoản không hợp lệ.');
  return new ObjectId(value);
}

function amount(value: string, signed = false) {
  if (typeof value !== 'string') throw new InputError('Nhập số VND nguyên hoặc để trống.');
  const raw = value.trim().replace(/^[−]/, '-');
  const negative = signed && raw.startsWith('-');
  let parsed: number | null;
  try {
    parsed = openingBalance(negative ? raw.slice(1) : raw);
  } catch {
    throw new InputError('Nhập số VND nguyên hoặc để trống.');
  }
  if (parsed === null && negative) throw new InputError('Nhập số VND nguyên sau dấu âm.');
  return parsed === null ? null : negative && parsed ? -parsed : parsed;
}

const today = vietnamDate;
const endDate = (p: Period) => p.ends_on ?? today();

function checkDate(period: Period, date: string) {
  if (!dateValid(date) || date < period.starts_on || date > endDate(period) || date > today())
    throw new InputError('Chọn ngày trong kỳ, không sau hôm nay.');
}

function movement(r: Pick<Entry, 'amount'>) {
  return Number(r.amount);
}

function flow(rows: Entry[]) {
  let income = 0;
  let expense = 0;
  for (const r of rows) {
    if (r.kind === 'expense') expense += movement(r);
    if (r.kind === 'income' || r.kind === 'interest') income += movement(r);
  }
  return { income, expense };
}

async function getPeriods(c: Store, session: ClientSession) {
  return c.find<WithId<Period>>({ type: 'period' }, { session }).sort({ month_label: 1 }).toArray();
}
async function requirePeriod(c: Store, id: string, session: ClientSession) {
  const period = await c.findOne<WithId<Period>>({ type: 'period', _id: oid(id) }, { session });
  if (!period) throw new InputError('Không tìm thấy kỳ.');
  return period;
}

type SnapshotData = {
  periods: WithId<Period>[];
  rows: WithId<Entry>[];
  wallets: WithId<Wallet>[];
  debts: WithId<Obligation>[];
};

async function snapshotData(c: Store, session: ClientSession) {
  const periods = await getPeriods(c, session);
  const rows = await c
    .find<WithId<Entry>>({ type: 'transaction', voided_at: null }, { session })
    .toArray();
  const wallets = await c
    .find<WithId<Wallet>>({ type: 'account' }, { session })
    .sort({ created_at: 1 })
    .toArray();
  const debts = await c.find<WithId<Obligation>>({ type: 'debt' }, { session }).toArray();
  return { periods, rows, wallets, debts } satisfies SnapshotData;
}

function add(map: Map<string, number>, id: ObjectId | undefined, delta: number) {
  if (!id) return;
  const key = id.toHexString();
  map.set(key, (map.get(key) ?? 0) + delta);
}

function snapshot(data: SnapshotData, period: WithId<Period>, date: string, includeCurrent = true) {
  const includesMonth = (month: string) =>
    month < period.month_label || (includeCurrent && month === period.month_label);
  const ids = new Set(
    data.periods.filter((p) => includesMonth(p.month_label)).map((p) => p._id.toHexString()),
  );
  const net = new Map<string, number>();
  const principal = new Map<string, number>();
  const current: Entry[] = [];
  const openingDates = new Map(
    data.wallets.map((wallet) => [wallet._id.toHexString(), wallet.opening_date]),
  );
  function addAfterOpening(id: ObjectId | undefined, delta: number, occurred: string) {
    const start = id && openingDates.get(id.toHexString());
    if (start && occurred >= start) add(net, id, delta);
  }
  for (const row of data.rows) {
    if (row.occurred_on > date || !ids.has(row.period_id.toHexString())) continue;
    const n = movement(row);
    addAfterOpening(row.from_account_id, -n, row.occurred_on);
    addAfterOpening(row.to_account_id, n, row.occurred_on);
    if (row.debt_id && isDebtKind(row.kind))
      add(principal, row.debt_id, isPrincipal(row.kind) ? n : -n);
    if (row.period_id.equals(period._id)) current.push(row);
  }
  const carryAt = (carry: { date: string; month: string }) =>
    carry.date <= date && includesMonth(carry.month);
  const rows = data.wallets
    .filter((wallet) => wallet.opening_date <= date)
    .flatMap((wallet) => {
      const id = wallet._id.toHexString();
      const carry = (wallet.carryovers ?? [])
        .filter(carryAt)
        .reduce((sum, item) => sum + Number(item.net), 0);
      const book = Number(wallet.opening_balance) + carry + (net.get(id) ?? 0);
      if (wallet.archived_at && book === 0 && vietnamDate(wallet.archived_at) < date) return [];
      return [
        { id, name: wallet.name, kind: wallet.kind, book, actual: null },
      ] satisfies ReconcileRow[];
    });
  let receivable = 0;
  let payable = 0;
  for (const debt of data.debts) {
    if (debt.opened_on > date) continue;
    const carry = (debt.carryovers ?? [])
      .filter(carryAt)
      .reduce((sum, item) => sum + Number(item.principal) - Number(item.paid), 0);
    const balance =
      Number(debt.opening_principal) + carry + (principal.get(debt._id.toHexString()) ?? 0);
    if (debt.direction === 'payable') payable += balance;
    else receivable += balance;
  }
  const { income, expense } = flow(current);
  return {
    book:
      period.opening_liquid_balance == null
        ? null
        : Number(period.opening_liquid_balance) + income - expense,
    rows,
    liquid: rows.filter((r) => r.kind !== 'savings').reduce((total, r) => total + r.book, 0),
    savings: rows.filter((r) => r.kind === 'savings').reduce((total, r) => total + r.book, 0),
    payable,
    receivable,
  };
}

function viewMeasurement(
  doc: MeasurementDoc,
  data: SnapshotData,
  period: WithId<Period>,
): Measurement {
  const rows = doc.rows.map((row) => ({
    ...row,
    book: Number(row.book),
    actual: row.actual === null ? null : Number(row.actual),
  }));
  const book = doc.book === null ? null : Number(doc.book);
  const liquid = rows.filter((r) => r.kind !== 'savings');
  const actual =
    liquid.length > 0 && liquid.every((row) => row.actual !== null)
      ? liquid.reduce((total, row) => total + (row.actual ?? 0), 0)
      : null;
  const now = snapshot(data, period, doc.as_of_date);
  const old = new Map(rows.map((row) => [row.id, row.book]));
  const stale =
    now.book !== book ||
    now.rows.length !== old.size ||
    now.rows.some((row) => old.get(row.id) !== row.book);
  return {
    key: doc.request_id,
    date: doc.as_of_date,
    savedAt: doc.checked_at.toISOString(),
    book,
    rows,
    actual,
    difference: actual === null || book === null ? null : book - actual,
    stale,
  };
}

function measurements(c: Store, period: ObjectId, session: ClientSession) {
  return c
    .find<WithId<MeasurementDoc>>({ type: 'reconciliation', period_id: period }, { session })
    .sort({ as_of_date: -1, checked_at: -1, _id: -1 });
}

export async function latestReconciliation(
  period: WithId<Period>,
  session: ClientSession,
): Promise<Measurement | null> {
  const c = await collection();
  const [doc] = await measurements(c, period._id, session).limit(1).toArray();
  return doc ? viewMeasurement(doc, await snapshotData(c, session), period) : null;
}
export async function reconcileView(id: string, requested?: string): Promise<ReconcileView> {
  const c = await collection();
  return readSnapshot(async (session) => {
    const period = await requirePeriod(c, id, session);
    if (period.status === 'summary_only') throw new InputError('Kỳ chỉ còn tổng hợp.');
    const date = requested ?? endDate(period);
    checkDate(period, date);
    const data = await snapshotData(c, session);
    const history = await measurements(c, period._id, session).toArray();
    const ledger = snapshot(data, period, date);
    return {
      date,
      book: ledger.book,
      rows: ledger.rows,
      history: history.map((doc) => viewMeasurement(doc, data, period)),
    };
  });
}

export async function recordReconciliation(
  period: WithId<Period>,
  key: string,
  input: ReconcileInput,
  session: ClientSession,
) {
  const c = await collection();
  const repeat = await c.findOne<WithId<MeasurementDoc>>(
    { type: 'reconciliation', request_id: key },
    { session },
  );
  if (repeat) {
    if (!repeat.period_id.equals(period._id)) throw new InputError('Lần đối soát thuộc kỳ khác.');
    return false;
  }
  checkDate(period, input.date);
  const ledger = snapshot(await snapshotData(c, session), period, input.date);
  const valid = new Set(ledger.rows.map((row) => row.id));
  if (!Array.isArray(input.actual) || input.actual.length > valid.size)
    throw new InputError('Danh sách tài khoản không hợp lệ. Hãy tải lại mốc đối soát.');
  const balances = new Map<string, number | null>();
  for (const row of input.actual) {
    if (!valid.has(row.account) || balances.has(row.account))
      throw new InputError('Tài khoản đã thay đổi. Hãy tải lại mốc đối soát.');
    balances.set(row.account, amount(row.value, true));
  }
  if (![...balances.values()].some((value) => value !== null))
    throw new InputError('Nhập ít nhất một số dư thực tế, có thể nhập 0.');
  // Serialize a saved measurement with deletion of any account in its snapshot.
  const locked = await c.updateMany(
    { type: 'account', _id: { $in: ledger.rows.map((row) => oid(row.id)) } },
    { $inc: { movement_revision: 1 } },
    { session },
  );
  if (locked.matchedCount !== ledger.rows.length)
    throw new InputError('Tài khoản đã thay đổi. Hãy tải lại mốc đối soát.');
  await c.insertOne(
    {
      type: 'reconciliation',
      period_id: period._id,
      request_id: key,
      as_of_date: input.date,
      checked_at: new Date(),
      book: ledger.book === null ? null : Long.fromNumber(ledger.book),
      rows: ledger.rows.map((row) => {
        const actual = balances.get(row.id) ?? null;
        return {
          ...row,
          book: Long.fromNumber(row.book),
          actual: actual === null ? null : Long.fromNumber(actual),
        };
      }),
    },
    { session },
  );
  return true;
}

async function groupedExpenses(
  c: Store,
  session: ClientSession,
  rows: Pick<Entry, 'category_id' | 'amount'>[],
) {
  const byId = new Map<string, number>();
  for (const row of rows) {
    const id = row.category_id?.toHexString() ?? '';
    byId.set(id, (byId.get(id) ?? 0) + movement(row));
  }
  const ids = [...byId.keys()].filter(Boolean).map((id) => new ObjectId(id));
  const names = ids.length
    ? await c.find<WithId<Group>>({ type: 'category', _id: { $in: ids } }, { session }).toArray()
    : [];
  const nameById = new Map(names.map((n) => [n._id.toHexString(), n.name]));
  const byName = new Map<string, number>();
  for (const [id, sum] of byId) {
    const title = nameById.get(id) ?? 'Chưa phân nhóm';
    byName.set(title, (byName.get(title) ?? 0) + sum);
  }
  return [...byName].map(([title, sum]) => ({ title, sum })).sort((a, b) => b.sum - a.sum);
}

export async function periodExpenseGroups(id: string) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const c = await collection();
  return readSnapshot(async (session) => {
    const period = await c.findOne<WithId<Period>>({ type: 'period', _id: oid(id) }, { session });
    if (!period) return null;
    const { month_label: month, status } = period;
    if (status === 'summary_only') {
      return { month, status, total: Number(period.summary?.total_expense ?? 0), groups: [] };
    }
    const rows = await c
      .find({ type: 'transaction', period_id: period._id, kind: 'expense', voided_at: null }, { session })
      .project<Pick<Entry, 'category_id' | 'amount'>>({ _id: 0, category_id: 1, amount: 1 })
      .toArray();
    const groups = await groupedExpenses(c, session, rows);
    return { month, status, total: groups.reduce((total, group) => total + group.sum, 0), groups };
  });
}

export async function periodReports(id: string): Promise<Reports> {
  const c = await collection();
  return readSnapshot(async (session) => {
    const data = await snapshotData(c, session);
    const byPeriod = Map.groupBy(data.rows, (row) => row.period_id.toHexString());
    const rows = data.periods
      .map((p) => {
        const id = p._id.toHexString();
        return {
          id,
          month: p.month_label,
          status: p.status,
          summary: p.summary
            ? (Object.fromEntries(
                Object.entries(p.summary).map(([field, value]) => [
                  field,
                  value === null ? null : Number(value),
                ]),
              ) as Summary)
            : emptySummary(flow(byPeriod.get(id) ?? []).expense),
          archiveAllowed: p.status === 'closed' && !!p.ends_on,
        };
      })
      .reverse();
    const period = data.periods.find((p) => p._id.equals(id));
    let selected: PeriodDetail | null = null;
    if (period && period.status !== 'summary_only') {
      const entries = byPeriod.get(id) ?? [];
      const print = flow(entries);
      const openingBalance =
        period.opening_liquid_balance == null ? null : Number(period.opening_liquid_balance);
      const closing = snapshot(data, period, endDate(period));
      const opening = snapshot(data, period, period.starts_on, false);
      const plans = await c
        .find<WithId<PlannedExpense>>(
          {
            type: 'planned_expense',
            period_id: period._id,
            cancelled_at: null,
          },
          { session },
        )
        .toArray();
      const [latest] = await measurements(c, period._id, session).limit(1).toArray();
      const expenses = entries.filter((entry) => entry.kind === 'expense');
      const categories = await groupedExpenses(c, session, expenses);
      const paid = new Map<string, number>();
      for (const entry of expenses) {
        add(paid, entry.plan_id, movement(entry));
      }
      const planTotals = { planned: 0, paid: 0, remaining: 0, over: 0 };
      for (const plan of plans) {
        const n = paid.get(plan._id.toHexString()) ?? 0;
        const planned = Number(plan.planned_amount);
        planTotals.planned += planned;
        planTotals.paid += n;
        planTotals.remaining += Math.max(0, planned - n);
        planTotals.over += Math.max(0, n - planned);
      }
      selected = {
        id,
        ...print,
        opening: openingBalance,
        expected: openingBalance === null ? null : openingBalance + print.income - print.expense,
        liquidStart: opening.liquid,
        liquidEnd: closing.liquid,
        payable: closing.payable,
        receivable: closing.receivable,
        savings: closing.savings,
        plans: planTotals,
        categories,
        latest: latest ? viewMeasurement(latest, data, period) : null,
      };
    }
    return {
      rows,
      selected,
      totalExpense: rows.reduce((total, row) => total + row.summary.total_expense, 0),
    };
  });
}

function checkArchivable(period: WithId<Period>) {
  if (period.status !== 'closed') throw new InputError('Chỉ xóa chi tiết kỳ đã đóng.');
  if (!period.ends_on) throw new InputError('Kỳ chưa có ngày kết thúc. Hãy kiểm tra dữ liệu.');
}

type Daily = Map<string, Map<string, bigint>>;
function dailyDelta(days: Daily, id: ObjectId | undefined, date: string, n: bigint) {
  if (!id) return;
  const key = id.toHexString();
  const entries = days.get(key) ?? new Map<string, bigint>();
  entries.set(date, (entries.get(date) ?? 0n) + n);
  days.set(key, entries);
}
function range(days: Map<string, bigint>) {
  let total = 0n;
  let floor = 0n;
  for (const date of [...days.keys()].sort()) {
    total += days.get(date)!;
    if (total < floor) floor = total;
  }
  return { net: Long.fromBigInt(total), floor: Long.fromBigInt(floor) };
}

export async function archivePreview(id: string): Promise<ArchivePreview> {
  const c = await collection();
  return readSnapshot(async (session) => {
    const period = await requirePeriod(c, id, session);
    checkArchivable(period);
    const f = { period_id: period._id };
    const entries = await c
      .find<WithId<Entry>>({ ...f, type: 'transaction' }, { session })
      .toArray();
    const plans = await c.countDocuments({ ...f, type: 'planned_expense' }, { session });
    const reconciliations = await c.countDocuments({ ...f, type: 'reconciliation' }, { session });
    const latest = await latestReconciliation(period, session);
    return {
      id,
      month: period.month_label,
      revision: period.revision,
      amount: flow(entries.filter((row) => !row.voided_at)).expense,
      transactions: entries.length,
      plans,
      reconciliations,
      suggested: latest && !latest.stale ? latest.difference : null,
      suggestedDate: latest && !latest.stale && latest.difference !== null ? latest.date : null,
    };
  });
}

export async function archivePeriod(
  id: string,
  revision: number,
  key: string,
  values: SummaryInput,
) {
  if (!Number.isInteger(revision) || !/^[a-f0-9-]{36}$/.test(key))
    throw new InputError('Yêu cầu xóa không hợp lệ.');
  const c = await collection();
  const { client } = await database();
  await client.withSession((session) =>
    session.withTransaction(async () => {
      const period = await requirePeriod(c, id, session);
      if (period.status === 'summary_only' && period.archive_request_id === key) return;
      checkArchivable(period);
      if (period.revision !== revision)
        throw new InputError('Kỳ đã thay đổi. Hãy xem trước lại rồi xác nhận.');
      const locked = await c.updateOne(
        { type: 'period', _id: period._id, status: 'closed', revision },
        { $inc: { revision: 1 } },
        { session },
      );
      if (!locked.matchedCount) throw new InputError('Kỳ đã thay đổi. Hãy xem trước lại.');
      const f = { period_id: period._id };
      const entries = await c
        .find<WithId<Entry>>({ ...f, type: 'transaction', voided_at: null }, { session })
        .toArray();
      const plans = await c
        .find<WithId<PlannedExpense>>(
          { ...f, type: 'planned_expense' },
          { session, projection: { _id: 1 } },
        )
        .toArray();
      if (
        plans.length &&
        (await c.findOne(
          {
            type: 'transaction',
            period_id: { $ne: period._id },
            plan_id: { $in: plans.map((plan) => plan._id) },
          },
          { session },
        ))
      )
        throw new InputError('Có khoản chi kỳ khác đang tham chiếu dự tính của kỳ này.');
      const summary: NonNullable<Period['summary']> = {
        total_expense: Long.fromNumber(flow(entries).expense),
        discrepancy: null,
        future_fuel: null,
        electricity: null,
        water: null,
        incidental: null,
      };
      for (const [field] of summaryFields) {
        const value = amount(values[field], field === 'discrepancy');
        summary[field] = value === null ? null : Long.fromNumber(value);
      }
      const accountDays: Daily = new Map();
      const debtDays: Daily = new Map();
      const principal = new Map<string, bigint>();
      const paid = new Map<string, bigint>();
      const wallets = await c
        .find<WithId<Wallet>>(
          { type: 'account' },
          { projection: { kind: 1, opening_date: 1 }, session },
        )
        .toArray();
      const accounts = new Map(wallets.map((wallet) => [wallet._id.toHexString(), wallet]));
      function walletFor(id?: ObjectId) {
        if (!id) return undefined;
        const wallet = accounts.get(id.toHexString());
        if (!wallet) throw new InputError('Có giao dịch tham chiếu tài khoản không còn tồn tại.');
        return wallet;
      }
      const lastDay = period.ends_on!;
      const inPeriod = (date: string) => period.starts_on <= date && date <= lastDay;
      for (const row of entries) {
        const from = walletFor(row.from_account_id);
        const to = walletFor(row.to_account_id);
        if (!inPeriod(row.occurred_on) && !flexibleJournalDate(row.kind, from?.kind, to?.kind))
          throw new InputError('Kỳ có giao dịch ngoài khoảng ngày. Hãy kiểm tra sổ.');
        const n = BigInt(row.amount.toString());
        if (from && row.occurred_on >= from.opening_date)
          dailyDelta(accountDays, from._id, row.occurred_on, -n);
        if (to && row.occurred_on >= to.opening_date)
          dailyDelta(accountDays, to._id, row.occurred_on, n);
        if (row.debt_id && isDebtKind(row.kind)) {
          const map = isPrincipal(row.kind) ? principal : paid;
          const id = row.debt_id.toHexString();
          map.set(id, (map.get(id) ?? 0n) + n);
          dailyDelta(debtDays, row.debt_id, row.occurred_on, isPrincipal(row.kind) ? n : -n);
        }
      }
      const carry = { month: period.month_label, date: lastDay };
      const now = new Date();
      for (const [id, days] of accountDays) {
        const regular = new Map([...days].filter(([date]) => inPeriod(date)));
        // The closing total cannot represent cash movements recorded outside the period dates.
        const carryovers = [...days]
          .filter(([date]) => !inPeriod(date))
          .map(([date, net]) => ({
            ...carry,
            date,
            net: Long.fromBigInt(net),
            floor: Long.fromBigInt(net < 0n ? net : 0n),
          }));
        if (regular.size) carryovers.push({ ...carry, ...range(regular) });
        const result = await c.updateOne(
          { type: 'account', _id: oid(id) },
          {
            $push: { carryovers: { $each: carryovers } },
            $inc: { movement_revision: 1 },
          },
          { session },
        );
        if (!result.matchedCount)
          throw new InputError('Có giao dịch tham chiếu tài khoản không còn tồn tại.');
      }
      for (const [id, days] of debtDays) {
        const result = await c.updateOne(
          { type: 'debt', _id: oid(id) },
          {
            $push: {
              carryovers: {
                ...carry,
                floor: range(days).floor,
                principal: Long.fromBigInt(principal.get(id) ?? 0n),
                paid: Long.fromBigInt(paid.get(id) ?? 0n),
              },
            },
            $inc: { revision: 1 },
          },
          { session },
        );
        if (!result.matchedCount)
          throw new InputError('Có giao dịch tham chiếu khoản nợ không còn tồn tại.');
      }
      await c.deleteMany(
        {
          ...f,
          type: { $in: ['transaction', 'planned_expense', 'reconciliation'] },
        },
        { session },
      );
      await c.updateOne(
        { _id: period._id, type: 'period' },
        {
          $set: {
            status: 'summary_only',
            summary,
            archive_request_id: key,
            updated_at: now,
          },
          $unset: { starts_on: '', ends_on: '', opening_liquid_balance: '' },
        },
        { session },
      );
    }),
  );
}
