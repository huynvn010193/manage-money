import 'server-only';
import { Long, ObjectId, type WithId, type ClientSession } from 'mongodb';
import { ledger, database, readSnapshot } from './db';
import {
  accountKinds,
  debtKind,
  flexibleJournalDate,
  isDebtKind,
  isPrincipal,
  InputError,
  parseLine,
  type Account,
  type AccountDeletion,
  type Book,
  type Change,
  type Debt,
  type Request,
  type Row,
} from './book';
import { dateValid, vietnamDate, openingBalance, parseDateInput } from './period';
import type { Period } from './ledger';
import { latestReconciliation, recordReconciliation, type MeasurementDoc } from './report-store';

type Stamp = { created_at: Date; updated_at: Date };
export type AccountCarry = {
  month: string;
  date: string;
  net: Long;
  floor: Long;
};
export type DebtCarry = {
  month: string;
  date: string;
  principal: Long;
  paid: Long;
  floor: Long;
};
export type Wallet = Stamp & {
  type: 'account';
  name: string;
  kind: Account['kind'];
  opening_date: string;
  opening_balance: Long;
  carryovers?: AccountCarry[];
  archived_at?: Date;
  revision: number;
};
export type Obligation = Stamp & {
  type: 'debt';
  counterparty: string;
  direction: Debt['direction'];
  opened_on: string;
  opening_principal: Long;
  carryovers?: DebtCarry[];
  note: string;
  request_id: string;
  revision: number;
};
export type PlannedExpense = Stamp & {
  type: 'planned_expense';
  period_id: ObjectId;
  title: string;
  planned_on?: string;
  planned_amount: Long;
  note: string;
  request_id: string;
  last_request_id: string;
  revision: number;
  cancelled_at?: Date;
};
export type Group = {
  type: 'category';
  name: string;
  kind: 'income' | 'expense';
  archived_at?: Date;
  created_at: Date;
  updated_at: Date;
};
export type Entry = Stamp & {
  type: 'transaction';
  period_id: ObjectId;
  occurred_on: string;
  kind: Row['kind'];
  amount: Long;
  from_account_id?: ObjectId;
  to_account_id?: ObjectId;
  category_id?: ObjectId;
  debt_id?: ObjectId;
  savings_id?: ObjectId;
  plan_id?: ObjectId;
  highlighted?: boolean;
  description: string;
  note: string;
  voided_at?: Date;
  revision: number;
  request_id: string;
  last_request_id: string;
};
type Doc = Wallet | Entry | Group | Period | Obligation | PlannedExpense | MeasurementDoc;
const bookCollection = () => ledger<Doc>();
type Store = Awaited<ReturnType<typeof bookCollection>>;

// Additive, versioned indexes. Only create them on the first write.
let prepared: Promise<string[]> | undefined;
function ensureIndexes(c: Store) {
  prepared ??= c
    .createIndexes([
      {
        name: 'v2_request',
        key: { request_id: 1 },
        unique: true,
        partialFilterExpression: {
          type: 'transaction',
          request_id: { $exists: true },
        },
      },
      {
        name: 'v2_journal',
        key: { period_id: 1, occurred_on: -1, created_at: 1 },
        partialFilterExpression: { type: 'transaction' },
      },
      {
        name: 'v2_account',
        key: { name: 1 },
        unique: true,
        partialFilterExpression: { type: 'account', archived_at: null },
      },
      {
        name: 'v2_category',
        key: { kind: 1, name: 1 },
        unique: true,
        partialFilterExpression: { type: 'category', archived_at: null },
      },
      {
        name: 'v3_debt_request',
        key: { request_id: 1 },
        unique: true,
        partialFilterExpression: {
          type: 'debt',
          request_id: { $exists: true },
        },
      },
      {
        name: 'v3_debt_journal',
        key: { debt_id: 1, occurred_on: 1 },
        partialFilterExpression: {
          type: 'transaction',
          debt_id: { $exists: true },
        },
      },
      {
        name: 'v3_savings_from',
        key: { from_account_id: 1, occurred_on: 1 },
        partialFilterExpression: { type: 'transaction' },
      },
      {
        name: 'v3_savings_to',
        key: { to_account_id: 1, occurred_on: 1 },
        partialFilterExpression: { type: 'transaction' },
      },
      {
        name: 'v4_plan_period',
        key: { period_id: 1, created_at: 1 },
        partialFilterExpression: { type: 'planned_expense' },
      },
      {
        name: 'v4_plan_request',
        key: { request_id: 1 },
        unique: true,
        partialFilterExpression: {
          type: 'planned_expense',
          request_id: { $exists: true },
        },
      },
      {
        name: 'v4_plan_journal',
        key: { period_id: 1, plan_id: 1 },
        partialFilterExpression: {
          type: 'transaction',
          plan_id: { $exists: true },
        },
      },
      {
        name: 'v5_reconciliation_date',
        key: { period_id: 1, as_of_date: -1, checked_at: -1 },
        partialFilterExpression: { type: 'reconciliation' },
      },
      {
        name: 'v5_reconciliation_request',
        key: { request_id: 1 },
        unique: true,
        partialFilterExpression: {
          type: 'reconciliation',
          request_id: { $exists: true },
        },
      },
    ])
    .catch((error) => {
      prepared = undefined;
      throw error;
    });
  return prepared;
}

export async function loadBook(period: WithId<Period>, session: ClientSession): Promise<Book> {
  const c = await bookCollection();
  const today = vietnamDate();
  const wallets = await c
    .find<WithId<Wallet>>({ type: 'account' }, { session })
    .sort({ created_at: 1 })
    .toArray();
  const groups = await c.find<WithId<Group>>({ type: 'category' }, { session }).toArray();
  const rows = await c
    .find<WithId<Entry>>(
      {
        type: 'transaction',
        period_id: period._id,
        voided_at: null,
      },
      { session },
    )
    .sort({ occurred_on: -1, created_at: 1, _id: 1 })
    .toArray();
  const flows = await c
    .aggregate<{ _id: { from?: ObjectId; to?: ObjectId; date: string }; net: Long }>(
      [
        {
          $match: {
            type: 'transaction',
            voided_at: null,
            occurred_on: { $lte: today },
          },
        },
        {
          $group: {
            _id: { from: '$from_account_id', to: '$to_account_id', date: '$occurred_on' },
            net: { $sum: '$amount' },
          },
        },
      ],
      { session },
    )
    .toArray();
  const obligations = await c
    .find<WithId<Obligation>>({ type: 'debt' }, { session })
    .sort({ created_at: 1 })
    .toArray();
  const plans = await c
    .find<WithId<PlannedExpense>>(
      {
        type: 'planned_expense',
        period_id: period._id,
        cancelled_at: null,
      },
      { session },
    )
    .sort({ created_at: 1, _id: 1 })
    .toArray();
  const latest = await latestReconciliation(period, session);
  const savings = wallets.filter((a) => a.kind === 'savings').map((a) => a._id);
  const history =
    savings.length || obligations.length
      ? await c
          .find<WithId<Entry>>(
            {
              type: 'transaction',
              voided_at: null,
              occurred_on: { $lte: today },
              $or: [
                { debt_id: { $exists: true } },
                { from_account_id: { $in: savings } },
                { to_account_id: { $in: savings } },
                { savings_id: { $in: savings } },
              ],
            },
            { session },
          )
          .sort({ occurred_on: -1, created_at: -1, _id: -1 })
          .toArray()
      : [];
  const changes = new Map<string, number>();
  const openingDates = new Map(
    wallets.map((wallet) => [wallet._id.toHexString(), wallet.opening_date]),
  );
  function add(id: ObjectId | undefined, delta: number, date: string) {
    const key = id?.toHexString();
    if (!key) return;
    const start = openingDates.get(key);
    if (start && date >= start) changes.set(key, (changes.get(key) ?? 0) + delta);
  }
  for (const f of flows) {
    add(f._id.from, -Number(f.net), f._id.date);
    add(f._id.to, Number(f.net), f._id.date);
  }
  const names = new Map(groups.map((g) => [g._id.toHexString(), g.name]));
  const mapRow = (r: WithId<Entry>): Row => ({
    id: r._id.toHexString(),
    period: r.period_id.toHexString(),
    date: r.occurred_on,
    title: r.description,
    kind: r.kind,
    amount: Number(r.amount),
    account: (r.from_account_id ?? r.to_account_id)?.toHexString() ?? '',
    destination: r.kind === 'transfer' ? (r.to_account_id?.toHexString() ?? '') : '',
    group: names.get(r.category_id?.toHexString() ?? '') ?? '',
    note: r.note ?? '',
    debt: r.debt_id?.toHexString(),
    savings: r.savings_id?.toHexString(),
    plan: r.plan_id?.toHexString(),
    highlighted: r.kind === 'expense' && r.highlighted === true,
    revision: r.revision ?? 0,
  });
  const debtHistory = Map.groupBy(history, (r) => r.debt_id?.toHexString());
  return {
    opening: period.opening_liquid_balance == null ? null : Number(period.opening_liquid_balance),
    accounts: wallets.map((a) => {
      const id = a._id.toHexString(),
        initial = Number(a.opening_balance);
      return {
        id,
        name: a.name,
        start: a.opening_date,
        initial,
        balance:
          initial +
          (changes.get(id) ?? 0) +
          (a.carryovers ?? []).reduce(
            (sum, carry) => sum + (carry.date <= today ? Number(carry.net) : 0),
            0,
          ),
        kind: a.kind,
        revision: a.revision,
        archived: !!a.archived_at,
      };
    }),
    entries: rows.map(mapRow),
    latestReconciliation: latest,
    plans: plans.map((plan) => ({
      id: plan._id.toHexString(),
      title: plan.title,
      date: plan.planned_on,
      amount: Number(plan.planned_amount),
      note: plan.note ?? '',
      revision: plan.revision,
    })),
    financeHistory: history.map(mapRow),
    debts: obligations.map((d) => {
      const id = d._id.toHexString();
      const opening = Number(d.opening_principal);
      let principal =
        opening + (d.carryovers ?? []).reduce((sum, carry) => sum + Number(carry.principal), 0);
      let paid = (d.carryovers ?? []).reduce((sum, carry) => sum + Number(carry.paid), 0);
      for (const row of debtHistory.get(id) ?? []) {
        if (!isDebtKind(row.kind)) continue;
        if (isPrincipal(row.kind)) principal += Number(row.amount);
        else paid += Number(row.amount);
      }
      return {
        id,
        counterparty: d.counterparty,
        direction: d.direction,
        start: d.opened_on,
        opening,
        principal,
        paid,
        balance: principal - paid,
        note: d.note,
      };
    }),
  };
}

function oid(id: string) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id))
    throw new InputError('Mã tham chiếu không hợp lệ.');
  return new ObjectId(id);
}

async function accountDeletionEntries(c: Store, session: ClientSession, wallet: WithId<Wallet>) {
  if (!wallet.archived_at) throw new InputError('Hãy ngừng sử dụng tài khoản trước khi xóa.');
  if (wallet.carryovers?.length)
    throw new InputError('Tài khoản có số dư chuyển tiếp từ kỳ đã xóa chi tiết.');
  const rows = await c
    .find(
      {
        type: 'transaction',
        $or: [
          { from_account_id: wallet._id },
          { to_account_id: wallet._id },
          { savings_id: wallet._id },
        ],
      },
      { session },
    )
    .project<Pick<WithId<Entry>, '_id' | 'period_id' | 'voided_at'>>({ period_id: 1, voided_at: 1 })
    .toArray();
  if (rows.some((row) => !(row.voided_at instanceof Date)))
    throw new InputError('Tài khoản còn giao dịch chưa hủy.');
  if (Number(wallet.opening_balance) !== 0)
    throw new InputError('Chỉ xóa được tài khoản có số dư 0 đ.');
  if (
    await c.findOne(
      { type: 'reconciliation', 'rows.id': wallet._id.toHexString() },
      { projection: { _id: 1 }, session },
    )
  )
    throw new InputError('Tài khoản còn được lưu trong lịch sử đối soát.');
  return rows;
}

export async function previewAccountDeletion(id: string, allowSavings = true): Promise<AccountDeletion> {
  const c = await bookCollection();
  return readSnapshot(async (session) => {
    const wallet = await c.findOne<WithId<Wallet>>({ type: 'account', _id: oid(id) }, { session });
    if (!wallet) throw new InputError('Tài khoản đã được xóa. Hãy tải lại sổ.');
    if (!allowSavings && wallet.kind === 'savings') throw new InputError('Hãy mở khóa Tiết kiệm.');
    const rows = await accountDeletionEntries(c, session, wallet);
    return { id, name: wallet.name, revision: wallet.revision, voidedCount: rows.length };
  });
}

async function deleteAccount(
  c: Store,
  session: ClientSession,
  change: Extract<Change, { op: 'delete-account' }>,
  now: Date,
) {
  const { id, revision, voidedCount } = change;
  if (!Number.isSafeInteger(revision) || !Number.isSafeInteger(voidedCount) || voidedCount < 0)
    throw new InputError('Hãy kiểm tra lại tài khoản trước khi xác nhận xóa.');
  const filter = { type: 'account' as const, _id: oid(id) };
  const wallet = await c.findOne<WithId<Wallet>>(filter, { session });
  if (!wallet) return;
  const rows = await accountDeletionEntries(c, session, wallet);
  if (wallet.revision !== revision || rows.length !== voidedCount)
    throw new InputError('Dữ liệu đã thay đổi. Hãy xem lại tài khoản trước khi xóa.');

  const deleted = await c.deleteOne({ ...filter, revision }, { session });
  if (deleted.deletedCount !== 1)
    throw new InputError('Dữ liệu đã thay đổi. Hãy xem lại tài khoản trước khi xóa.');
  if (!rows.length) return;
  const periods = [...new Set(rows.map((row) => row.period_id.toHexString()))].map(oid);
  const touched = await c.updateMany(
    { type: 'period', _id: { $in: periods }, status: { $in: ['open', 'closed'] } },
    { $inc: { revision: 1 }, $set: { updated_at: now } },
    { session },
  );
  if (touched.matchedCount !== periods.length)
    throw new InputError('Không tìm thấy kỳ của giao dịch đã hủy.');
  const removed = await c.deleteMany(
    { type: 'transaction', _id: { $in: rows.map((row) => row._id) }, voided_at: { $type: 'date' } },
    { session },
  );
  if (removed.deletedCount !== rows.length)
    throw new InputError('Dữ liệu đã thay đổi. Hãy xem lại tài khoản trước khi xóa.');
}

async function checkAccount(
  c: Store,
  session: ClientSession,
  id: string,
  existing: (ObjectId | undefined)[],
) {
  const account = await c.findOne<WithId<Wallet>>({ _id: oid(id), type: 'account' }, { session });
  if (!account || (account.archived_at && !existing.some((x) => account._id.equals(x))))
    throw new InputError('Tài khoản không còn hoạt động.', 'account');
  return account;
}

function checkAccountDate(account: Wallet, date: string) {
  if (account.opening_date > date)
    throw new InputError('Ngày giao dịch trước ngày mở ' + account.name + '.', 'date');
}

type Movement = Pick<
  Entry,
  'occurred_on' | 'kind' | 'amount' | 'from_account_id' | 'to_account_id' | 'debt_id'
>;

type Checkpoint = { month: string; date: string; net: bigint; floor: bigint };
const units = (value: Long) => BigInt(value.toString());

function validateTimeline(
  opening: bigint,
  rows: WithId<Entry>[],
  previous: WithId<Entry> | null | undefined,
  next: (Movement & { period_id: ObjectId }) | undefined,
  months: Map<string, string>,
  checkpoints: Checkpoint[],
  delta: (row: Movement) => bigint,
  verify: (balance: bigint, offset: bigint, date: string) => void,
) {
  const timeline = new Map<string, { base: bigint; offset: bigint; floor: bigint; date: string }>();
  function update(period: ObjectId, date: string, base: bigint, offset: bigint) {
    const month = months.get(period.toHexString());
    if (!month) throw new InputError('Tìm thấy giao dịch không có kỳ.');
    const key = month + ':' + date;
    const old = timeline.get(key);
    timeline.set(key, {
      base: (old?.base ?? 0n) + base,
      offset: (old?.offset ?? 0n) + offset,
      floor: 0n,
      date,
    });
  }
  for (const row of rows) update(row.period_id, row.occurred_on, delta(row), 0n);
  if (previous) update(previous.period_id, previous.occurred_on, 0n, -delta(previous));
  if (next) update(next.period_id, next.occurred_on, 0n, delta(next));
  for (const checkpoint of checkpoints) {
    timeline.set(checkpoint.month + ':~', {
      base: checkpoint.net,
      offset: 0n,
      floor: checkpoint.floor,
      date: checkpoint.date,
    });
  }
  let balance = opening;
  let offset = 0n;
  for (const key of [...timeline.keys()].sort()) {
    const point = timeline.get(key)!;
    // An archived period retains the lowest daily balance change as well as its final change.
    if (key.endsWith(':~')) verify(balance + point.floor, offset, point.date);
    balance += point.base;
    offset += point.offset;
    verify(balance, offset, point.date);
  }
}

async function checkMovements(
  c: Store,
  session: ClientSession,
  previous?: WithId<Entry> | null,
  next?: Movement & { period_id: ObjectId },
) {
  const ids = [
    previous?.from_account_id,
    previous?.to_account_id,
    next?.from_account_id,
    next?.to_account_id,
  ].filter((id): id is ObjectId => !!id);
  const savings = ids.length
    ? await c
        .find<WithId<Wallet>>({ type: 'account', kind: 'savings', _id: { $in: ids } }, { session })
        .sort({ _id: 1 })
        .toArray()
    : [];
  const debtId = previous?.debt_id ?? next?.debt_id;
  if (!savings.length && !debtId) return;
  const periodDocuments = await c
    .find<WithId<Period>>({ type: 'period' }, { session, projection: { month_label: 1 } })
    .toArray();
  const months = new Map(
    periodDocuments.map((period) => [period._id.toHexString(), period.month_label]),
  );
  for (const account of savings) {
    const id = account._id;
    // Writes to the same savings account must serialize, even when entered in different periods.
    await c.updateOne(
      { _id: id, type: 'account' },
      { $inc: { movement_revision: 1 } },
      { session },
    );
    const rows = await c
      .find<WithId<Entry>>(
        {
          type: 'transaction',
          voided_at: null,
          $or: [{ from_account_id: id }, { to_account_id: id }],
        },
        { session },
      )
      .toArray();
    const delta = (r: Movement) => {
      const amount = units(r.amount);
      return (
        (id.equals(r.to_account_id) ? amount : 0n) - (id.equals(r.from_account_id) ? amount : 0n)
      );
    };
    validateTimeline(
      units(account.opening_balance),
      rows,
      previous,
      next,
      months,
      (account.carryovers ?? []).map((carry) => ({
        ...carry,
        net: units(carry.net),
        floor: units(carry.floor),
      })),
      delta,
      (balance, offset, date) => {
        if (offset < 0n && balance + offset < 0n)
          throw new InputError(
            'Số dư tiết kiệm ' + account.name + ' không đủ vào ngày ' + date + '.',
            'amount',
          );
      },
    );
  }

  if (!debtId) return;
  const debt = (await c.findOneAndUpdate(
    { type: 'debt', _id: debtId },
    { $inc: { revision: 1 } },
    { session, returnDocument: 'after' },
  )) as WithId<Obligation> | null;
  if (!debt) throw new InputError('Khoản nợ không còn tồn tại.');
  const entries = await c
    .find<WithId<Entry>>(
      {
        type: 'transaction',
        debt_id: debtId,
        voided_at: null,
      },
      { session },
    )
    .toArray();
  if (next && next.occurred_on < debt.opened_on)
    throw new InputError('Ngày giao dịch trước ngày bắt đầu theo dõi khoản nợ.', 'date');
  validateTimeline(
    units(debt.opening_principal),
    entries,
    previous,
    next,
    months,
    (debt.carryovers ?? []).map((carry) => ({
      ...carry,
      net: units(carry.principal) - units(carry.paid),
      floor: units(carry.floor),
    })),
    (row) =>
      !isDebtKind(row.kind) ? 0n : isPrincipal(row.kind) ? units(row.amount) : -units(row.amount),
    (balance, offset, date) => {
      if (balance + offset < 0n)
        throw new InputError(
          'Số tiền vượt dư gốc tại ngày ' + date + '. Kiểm tra các lần thanh toán.',
          'amount',
        );
    },
  );
}

function checkPeriodDate(period: Period, date: string) {
  if (!dateValid(date) || date > vietnamDate())
    throw new InputError('Ngày giao dịch không hợp lệ.', 'date');
  if (date < period.starts_on || (period.ends_on && date > period.ends_on))
    throw new InputError('Ngày nằm ngoài thời gian của kỳ đang xem.', 'date');
}

function principalAmount(value: string) {
  try {
    const amount = openingBalance(value);
    if (amount && amount > 0) return Long.fromNumber(amount);
  } catch {
    /* handled below */
  }
  throw new InputError('Nhập số tiền nguyên lớn hơn 0 đ.', 'amount');
}

type EntryFields = Movement &
  Pick<Entry, 'description' | 'note' | 'category_id' | 'savings_id' | 'plan_id' | 'highlighted'>;

async function storeEntry(
  c: Store,
  session: ClientSession,
  periodId: ObjectId,
  key: string,
  now: Date,
  fields: EntryFields,
  current?: WithId<Entry> | null,
) {
  await checkMovements(c, session, current, { ...fields, period_id: periodId });
  const set = { ...fields, updated_at: now, last_request_id: key };
  if (current) {
    const unset: Record<string, ''> = {};
    for (const field of [
      'from_account_id',
      'to_account_id',
      'category_id',
      'savings_id',
      'plan_id',
      'highlighted',
    ] as const) {
      if (!fields[field]) unset[field] = '';
    }
    await c.updateOne(
      { type: 'transaction', _id: current._id },
      { $set: set, $unset: unset, $inc: { revision: 1 } },
      { session, ignoreUndefined: true },
    );
    return current._id.toHexString();
  }
  const added = await c.insertOne(
    {
      type: 'transaction',
      period_id: periodId,
      request_id: key,
      revision: 1,
      created_at: now,
      ...set,
    },
    { session, ignoreUndefined: true },
  );
  return added.insertedId.toHexString();
}

async function storePlan(
  c: Store,
  session: ClientSession,
  periodId: ObjectId,
  key: string,
  now: Date,
  change: Extract<Request['change'], { op: 'plan' | 'cancel-plan' }>,
) {
  const filter = { type: 'planned_expense' as const, period_id: periodId };
  const current = change.id
    ? await c.findOne<WithId<PlannedExpense>>({ ...filter, _id: oid(change.id) }, { session })
    : null;
  if (change.id) {
    if (current?.last_request_id === key) return;
    if (!current || current.cancelled_at || current.revision !== change.revision)
      throw new InputError('Dự tính đã thay đổi. Hãy tải lại sổ trước khi sửa tiếp.');
  } else {
    const repeat = await c.findOne<WithId<PlannedExpense>>(
      { type: 'planned_expense', request_id: key },
      { session },
    );
    if (repeat) {
      if (!repeat.period_id.equals(periodId)) throw new InputError('Dự tính thuộc kỳ khác.');
      return;
    }
  }

  const stamp = { updated_at: now, last_request_id: key };
  if (change.op === 'cancel-plan') {
    const plan = oid(change.id);
    if (
      await c.findOne(
        {
          type: 'transaction',
          period_id: periodId,
          plan_id: plan,
          voided_at: null,
        },
        { session },
      )
    )
      throw new InputError('Gỡ liên kết các khoản chi trước khi hủy dự tính.');
    await c.updateOne(
      { ...filter, _id: plan },
      {
        $set: { ...stamp, cancelled_at: now },
        $inc: { revision: 1 },
      },
      { session },
    );
    return;
  }

  const title = change.title.trim();
  if (!title || title.length > 120) throw new InputError('Nhập tên dự tính từ 1 đến 120 ký tự.');
  const note = change.note.trim();
  if (note.length > 500) throw new InputError('Ghi chú tối đa 500 ký tự.');
  if (change.date !== undefined && typeof change.date !== 'string')
    throw new InputError('Nhập ngày dự tính hợp lệ theo dạng dd/mm/yyyy.', 'date');
  const dateInput = change.date?.trim();
  const date = dateInput ? parseDateInput(dateInput) : null;
  if (dateInput && !date)
    throw new InputError('Nhập ngày dự tính hợp lệ theo dạng dd/mm/yyyy.', 'date');
  const fields = {
    title,
    note,
    ...(date ? { planned_on: date } : {}),
    planned_amount: principalAmount(change.amount),
    ...stamp,
  };
  if (current) {
    await c.updateOne(
      { ...filter, _id: current._id },
      {
        $set: fields,
        ...(dateInput === '' ? { $unset: { planned_on: '' } } : {}),
        $inc: { revision: 1 },
      },
      { session },
    );
    return;
  }
  await c.insertOne(
    { ...filter, ...fields, request_id: key, revision: 0, created_at: now },
    { session },
  );
}

async function requireLiquidAccounts(
  c: Store,
  session: ClientSession,
  change: Change,
  original: WithId<Entry> | null,
) {
  const locked = 'Hãy mở khóa Tiết kiệm.';
  if (change.op === 'account' && change.kind === 'savings') throw new InputError(locked);
  const accounts: ObjectId[] = [];
  for (const id of [original?.from_account_id, original?.to_account_id, original?.savings_id]) {
    if (id) accounts.push(id);
  }
  function add(id: string | undefined) {
    if (id) accounts.push(oid(id));
  }
  switch (change.op) {
    case 'account':
    case 'delete-account':
      add(change.id);
      break;
    case 'save':
      add(change.line.account);
      add(change.line.destination);
      add(change.line.savings);
      break;
    case 'debt':
    case 'debt-entry':
      add(change.account);
      break;
    case 'reconcile':
      if (Array.isArray(change.actual)) change.actual.forEach((row) => add(row.account));
      break;
  }
  if (accounts.length && await c.findOne(
    { type: 'account', kind: 'savings', _id: { $in: accounts } },
    { session, projection: { _id: 1 } },
  )) throw new InputError(locked);
}

async function apply(c: Store, session: ClientSession, { period, key, change: m }: Request, allowSavings: boolean) {
  const now = new Date(),
    periodId = oid(period);
  const conflict = 'Dữ liệu đã thay đổi. Hãy tải lại sổ trước khi sửa tiếp.';
  const state = await c.findOne<WithId<Period>>(
    { _id: periodId, type: 'period', status: { $in: ['open', 'closed'] } },
    { session },
  );
  if (!state) throw new InputError('Kỳ đã bị xóa hoặc không còn chi tiết.');
  const filter = {
    type: 'transaction' as const,
    period_id: periodId,
    voided_at: null,
  };
  const refersToEntry =
    m.op === 'save' || m.op === 'void' || m.op === 'debt-entry' ||
    m.op === 'link-plan' || m.op === 'highlight-expense';
  const current =
    refersToEntry && m.id
      ? await c.findOne<WithId<Entry>>(
          { type: 'transaction', period_id: periodId, _id: oid(m.id) },
          { session },
        )
      : null;

  if (!allowSavings) await requireLiquidAccounts(c, session, m, current);
  if (m.op === 'delete-account') return deleteAccount(c, session, m, now);

  if ((m.op === 'save' || m.op === 'debt-entry') && !m.id) {
    const repeat = await c.findOne<WithId<Entry>>(
      { type: 'transaction', request_id: key },
      { session },
    );
    if (repeat) {
      if (!repeat.period_id.equals(periodId)) throw new InputError(conflict);
      return repeat._id.toHexString();
    }
  }
  if (m.op === 'debt' && (await c.findOne({ type: 'debt', request_id: key }, { session }))) return;
  if (
    m.op === 'void' ||
    m.op === 'link-plan' ||
    m.op === 'highlight-expense' ||
    ((m.op === 'save' || m.op === 'debt-entry') && m.id)
  ) {
    if (current?.last_request_id === key) return current._id.toHexString();
    if (!current || current.voided_at || (current.revision ?? 0) !== m.revision)
      throw new InputError(conflict);
  }

  if (m.op === 'reconcile' && !(await recordReconciliation(state, key, m, session))) return;
  const touch = await c.updateOne(
    { _id: periodId, type: 'period', status: state.status },
    { $inc: { revision: 1 }, $set: { updated_at: now } },
    { session },
  );
  if (!touch.matchedCount) throw new InputError(conflict);
  if (m.op === 'reconcile') return;
  if (m.op === 'highlight-expense') {
    if (current?.kind !== 'expense') throw new InputError('Chỉ khoản chi được đánh dấu nổi bật.');
    if (typeof m.highlighted !== 'boolean') throw new InputError('Dấu nổi bật không hợp lệ.');
    const stamp = { last_request_id: key, updated_at: now };
    await c.updateOne(
      { ...filter, _id: current._id },
      {
        ...(m.highlighted ? { $set: { ...stamp, highlighted: true } } : { $set: stamp, $unset: { highlighted: '' } }),
        $inc: { revision: 1 },
      },
      { session },
    );
    return current._id.toHexString();
  }
  if (m.op === 'plan' || m.op === 'cancel-plan') {
    await storePlan(c, session, periodId, key, now, m);
    return;
  }
  if (m.op === 'link-plan') {
    if (current?.kind !== 'expense')
      throw new InputError('Chỉ khoản chi mới được liên kết với dự tính.');
    const plan = m.plan === null ? null : oid(m.plan);
    if (
      plan &&
      !(await c.findOne(
        {
          type: 'planned_expense',
          _id: plan,
          period_id: periodId,
          cancelled_at: null,
        },
        { session },
      ))
    )
      throw new InputError('Dự tính không còn hiệu lực hoặc thuộc kỳ khác.');
    const stamp = { last_request_id: key, updated_at: now };
    await c.updateOne(
      { ...filter, _id: current._id },
      {
        ...(plan
          ? { $set: { ...stamp, plan_id: plan } }
          : { $set: stamp, $unset: { plan_id: '' } }),
        $inc: { revision: 1 },
      },
      { session },
    );
    return current._id.toHexString();
  }
  if (m.op === 'opening') {
    const n = openingBalance(m.value);
    await c.updateOne(
      { _id: periodId, type: 'period' },
      n === null
        ? { $unset: { opening_liquid_balance: '' } }
        : { $set: { opening_liquid_balance: Long.fromNumber(n) } },
      { session },
    );
    return;
  }
  if (m.op === 'account') {
    const name = m.name.trim();
    if (!name || name.length > 48) throw new InputError('Nhập tên tài khoản từ 1 đến 48 ký tự.');
    if (m.id) {
      if (!Number.isInteger(m.revision)) throw new InputError(conflict);
      const updated = await c.updateOne(
        {
          type: 'account',
          _id: oid(m.id),
          revision: m.revision,
          archived_at: null,
        },
        {
          $set: {
            name,
            updated_at: now,
            ...(m.archive ? { archived_at: now } : {}),
          },
          $inc: { revision: 1 },
        },
        { session },
      );
      if (!updated.matchedCount) throw new InputError(conflict);
    } else {
      if (!Object.hasOwn(accountKinds, m.kind) || !dateValid(m.start) || m.start > vietnamDate())
        throw new InputError('Kiểm tra loại và ngày mở tài khoản.');
      const amount = openingBalance(m.initial);
      if (amount === null) throw new InputError('Nhập số dư ban đầu, có thể nhập 0.');
      await c.insertOne(
        {
          type: 'account',
          name,
          kind: m.kind,
          opening_balance: Long.fromNumber(amount),
          opening_date: m.start,
          revision: 0,
          created_at: now,
          updated_at: now,
        },
        { session },
      );
    }
    return;
  }
  if (m.op === 'void') {
    await checkMovements(c, session, current);
    await c.updateOne(
      { ...filter, _id: oid(m.id) },
      {
        $set: { voided_at: now, updated_at: now, last_request_id: key },
        $inc: { revision: 1 },
      },
      { session },
    );
    return m.id;
  }
  if (m.op === 'debt') {
    const counterparty = m.counterparty.trim();
    if (!counterparty || counterparty.length > 100)
      throw new InputError('Nhập tên đối tác từ 1 đến 100 ký tự.');
    if (m.direction !== 'payable' && m.direction !== 'receivable')
      throw new InputError('Chọn loại khoản nợ.');
    if (!dateValid(m.date) || m.date > vietnamDate())
      throw new InputError('Kiểm tra ngày bắt đầu theo dõi khoản nợ.', 'date');
    if (m.note.length > 500) throw new InputError('Ghi chú tối đa 500 ký tự.');
    if (m.mode !== 'opening' && m.mode !== 'new')
      throw new InputError('Chọn cách bắt đầu khoản nợ.');
    const cash = m.mode === 'new';
    const amount = principalAmount(m.amount);
    const added = await c.insertOne(
      {
        type: 'debt',
        counterparty,
        direction: m.direction,
        opened_on: m.date,
        opening_principal: cash ? Long.ZERO : amount,
        note: m.note.trim(),
        request_id: key,
        revision: 0,
        created_at: now,
        updated_at: now,
      },
      { session },
    );
    if (!cash) return;
    checkPeriodDate(state, m.date);
    const account = await checkAccount(c, session, m.account, []);
    checkAccountDate(account, m.date);
    const outgoing = m.direction === 'receivable';
    return storeEntry(c, session, periodId, key, now, {
      kind: debtKind(m.direction, true),
      occurred_on: m.date,
      amount,
      debt_id: added.insertedId,
      description: (outgoing ? 'Cho vay · ' : 'Đi vay · ') + counterparty,
      note: m.note.trim(),
      from_account_id: outgoing ? account._id : undefined,
      to_account_id: outgoing ? undefined : account._id,
    });
  }
  if (m.op === 'debt-entry') {
    const debtId = oid(m.debt);
    const debt = await c.findOne<WithId<Obligation>>({ _id: debtId, type: 'debt' }, { session });
    if (!debt) throw new InputError('Khoản nợ không còn tồn tại.');
    if (current && (!debtId.equals(current.debt_id) || !isDebtKind(current.kind)))
      throw new InputError('Giao dịch này không thuộc khoản nợ đang chọn.');
    checkPeriodDate(state, m.date);
    if (m.note.length > 500) throw new InputError('Ghi chú tối đa 500 ký tự.');
    const account = await checkAccount(c, session, m.account, [
      current?.from_account_id,
      current?.to_account_id,
    ]);
    checkAccountDate(account, m.date);
    const kind = current ? current.kind : debtKind(debt.direction, false);
    const outgoing = kind === 'lend' || kind === 'repay_principal';
    return storeEntry(
      c,
      session,
      periodId,
      key,
      now,
      {
        kind,
        occurred_on: m.date,
        amount: principalAmount(m.amount),
        debt_id: debtId,
        description:
          current?.description ?? (outgoing ? 'Trả gốc · ' : 'Thu gốc · ') + debt.counterparty,
        note: m.note.trim(),
        from_account_id: outgoing ? account._id : undefined,
        to_account_id: outgoing ? undefined : account._id,
      },
      current,
    );
  }
  if (m.op !== 'save') throw new InputError('Thao tác không hợp lệ.');
  if (current?.debt_id || (current && isDebtKind(current.kind)))
    throw new InputError('Sửa giao dịch này trong mục Công nợ.');
  const line = parseLine(m.line);
  const original = [current?.from_account_id, current?.to_account_id];
  const account = await checkAccount(c, session, line.account, original);
  const destination =
    line.kind === 'transfer'
      ? await checkAccount(c, session, line.destination, original)
      : undefined;
  if (!flexibleJournalDate(line.kind, account.kind, destination?.kind)) {
    checkPeriodDate(state, line.date);
    checkAccountDate(account, line.date);
    if (destination) checkAccountDate(destination, line.date);
  }
  const savingsId =
    line.kind === 'interest' && (line.savings || current?.savings_id?.toHexString());
  let saving: ObjectId | undefined;
  if (savingsId) {
    const source = await c.findOne<WithId<Wallet>>(
      { type: 'account', kind: 'savings', _id: oid(savingsId) },
      { session },
    );
    if (!source) throw new InputError('Không tìm thấy khoản tiết kiệm.');
    if (line.date < source.opening_date)
      throw new InputError('Ngày nhận lãi trước ngày mở khoản tiết kiệm.', 'date');
    saving = source._id;
  }
  const kind = line.kind === 'expense' ? 'expense' : 'income';
  let category: ObjectId | undefined;
  if (line.group) {
    const group = await c.findOneAndUpdate(
      { type: 'category', name: line.group, kind, archived_at: null },
      { $setOnInsert: { created_at: now, updated_at: now } },
      { upsert: true, returnDocument: 'after', session },
    );
    category = group!._id;
  }
  const outgoing = line.kind === 'expense' || line.kind === 'transfer';
  const highlighted = line.kind === 'expense' && (line.highlighted ?? (current?.highlighted === true));
  const fields = {
    occurred_on: line.date,
    kind: line.kind,
    description: line.title,
    amount: Long.fromNumber(line.amount),
    from_account_id: outgoing ? account._id : undefined,
    to_account_id: outgoing ? destination?._id : account._id,
    category_id: category,
    savings_id: saving,
    plan_id: line.kind === 'expense' ? current?.plan_id : undefined,
    highlighted: highlighted ? true : undefined,
    note: line.note,
  };
  return storeEntry(c, session, periodId, key, now, fields, current);
}

export async function changeBook(request: Request, allowSavings = true) {
  if (!/^[a-f0-9-]{36}$/.test(request.key)) throw new InputError('Mã yêu cầu không hợp lệ.');
  const c = await bookCollection();
  await ensureIndexes(c);
  const { client } = await database();
  const savedId = await client.withSession((session) =>
    session.withTransaction(() => apply(c, session, request, allowSavings)),
  );
  return readSnapshot(async (session) => {
    const period = await c.findOne<WithId<Period>>(
      { _id: oid(request.period), type: 'period' },
      { session },
    );
    if (!period || period.status === 'summary_only') throw new InputError('Kỳ không còn chi tiết.');
    return { ...(await loadBook(period, session)), savedId };
  });
}
