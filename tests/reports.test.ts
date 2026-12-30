import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Long, ObjectId } from 'mongodb';
import { blank, type Change } from '../src/lib/book';
import { changeBook } from '../src/lib/book-store';
import { database } from '../src/lib/db';
import { openPeriod, readLedger } from '../src/lib/ledger';
import { vietnamDate } from '../src/lib/period';
import {
  archivePeriod,
  archivePreview,
  periodExpenseGroups,
  periodReports,
  reconcileView,
} from '../src/lib/report-store';

test('Đối soát và xóa độc lập kỳ đã đóng', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replica.getUri();
  process.env.MONGODB_DB = 'fake_reports';
  process.env.MONGODB_COLLECTION = 'book';
  t.after(async () => {
    await globalThis.manageMoneyConnection?.then((client) => client.close());
    await replica.stop();
  });
  const db = await database();
  const docs = db.collection('book');
  const today = vietnamDate();
  const yesterday = vietnamDate(new Date(Date.now() - 86_400_000));
  const earlier = vietnamDate(new Date(Date.now() - 2 * 86_400_000));
  const oid = (id: string) => new ObjectId(id);
  await openPeriod('', 100_000);
  const firstPeriod = (await readLedger())!.selected;
  const first = firstPeriod._id.toHexString();
  await docs.updateOne({ _id: firstPeriod._id }, { $set: { starts_on: earlier } });
  const write = (change: Change, period = first, key = randomUUID()) =>
    changeBook({ period, key, change });

  const account = {
    op: 'account',
    kind: 'bank',
    name: 'Ví A',
    initial: '100000',
    start: earlier,
    archive: false,
  } as const;
  const {
    accounts: [bank],
  } = await write(account);
  const {
    accounts: [, cash],
  } = await write({ ...account, kind: 'cash', name: 'Ví B', initial: '0' });
  const measure = (a: string, b: string, date = yesterday, period = first, key = randomUUID()) =>
    write(
      {
        op: 'reconcile',
        date,
        actual: [
          { account: bank.id, value: a },
          { account: cash.id, value: b },
        ],
      },
      period,
      key,
    );
  const expense = (description: string, amount: string, date = today, group = '') =>
    ({
      op: 'save',
      line: { ...blank(date, bank.id), title: description, amount, group },
    }) as const;
  const receive = (description: string, amount: string, date = yesterday) =>
    ({
      op: 'save',
      line: { ...blank(date, bank.id, 'income'), title: description, amount },
    }) as const;

  const partial = (await measure('110.000', '')).latestReconciliation;
  assert.equal(partial?.actual, null);
  assert.equal(partial?.difference, null);
  const key = randomUUID();
  assert.equal(
    (await measure('110.000', '0', yesterday, first, key)).latestReconciliation?.difference,
    -10_000,
  );
  await measure('110.000', '0', yesterday, first, key);
  assert.equal((await reconcileView(first, yesterday)).history.length, 2);
  assert.equal((await write(receive('Thu bổ sung', '10000'))).latestReconciliation?.stale, true);
  const balanced = (await measure('100000', '10000')).latestReconciliation!;
  assert.equal(balanced.difference, 0);
  assert.deepEqual(
    balanced.rows.map((row) => row.book - row.actual!),
    [10_000, -10_000],
  );
  const earlierView = await reconcileView(first, earlier);
  assert.equal(earlierView.book, 100_000);
  assert.equal(earlierView.history.filter((item) => item.stale).length, 2);
  await assert.rejects(measure('', ''), /ít nhất/);
  await assert.rejects(measure('1,5', '0'), /VND nguyên/);
  await assert.rejects(measure('0', '0', '2000-01-01'), /Chọn ngày/);

  await write({ op: 'opening', value: '2000000' });
  await write(receive('Thu mới', '490000'));
  await write(expense('Chi kỳ đầu', '300000', yesterday, 'Ăn uống'));
  assert.equal((await measure('2100000', '0')).latestReconciliation?.difference, 100_000);
  const { selected: old } = await periodReports(first);
  assert.equal(old?.expected, 2_200_000);
  assert.equal(old?.income, 500_000);
  assert.equal(old?.expense, 300_000);
  assert.deepEqual((await periodExpenseGroups(first))?.groups, [{ title: 'Ăn uống', sum: 300_000 }]);
  assert.deepEqual(old?.categories, (await periodExpenseGroups(first))?.groups);
  assert.equal(old?.latest?.actual, 2_100_000);

  const {
    accounts: [, , savings],
  } = await write({ ...account, kind: 'savings', name: 'Quỹ A', initial: '0' });
  const transfer = (from: string, to: string, amount: string, date: string, title: string) =>
    ({
      op: 'save',
      line: { ...blank(date, from, 'transfer', to), amount, title },
    }) as const;
  const previousDeposit = await write(
    transfer(bank.id, savings.id, '500000', yesterday, 'Gửi kỳ trước'),
  );
  const deposit = previousDeposit.entries.find((row) => row.title === 'Gửi kỳ trước')!;
  const {
    debts: [debt],
  } = await write({
    op: 'debt',
    mode: 'opening',
    direction: 'payable',
    counterparty: 'Khoản vay mẫu',
    amount: '900000',
    date: yesterday,
    account: '',
    note: '',
  });

  await openPeriod(first, 2_100_000);
  const middlePeriod = (await readLedger())!.selected;
  const middle = middlePeriod._id.toHexString();
  assert.deepEqual(await periodExpenseGroups(middle), {
    month: middlePeriod.month_label, status: 'open', total: 0, groups: [],
  });
  await docs.updateOne({ _id: firstPeriod._id }, { $set: { ends_on: yesterday } });
  await docs.updateOne({ _id: middlePeriod._id }, { $set: { starts_on: yesterday } });
  assert.equal((await periodReports(middle)).selected?.latest, null);
  await assert.rejects(archivePreview(middle), /kỳ đã đóng/);
  await write(transfer(savings.id, bank.id, '500000', yesterday, 'Rút kỳ giữa'), middle);
  await write(transfer(bank.id, savings.id, '500000', today, 'Gửi lại kỳ giữa'), middle);
  await write(transfer(bank.id, cash.id, '100000', today, 'Chuyển ví'), middle);
  await write(
    {
      op: 'debt-entry',
      debt: debt.id,
      date: today,
      amount: '300000',
      account: bank.id,
      note: '',
    },
    middle,
  );
  const withExpense = await write(expense('Chi kỳ giữa', '3000000'), middle);
  const entered = withExpense.entries.find((row) => row.title === 'Chi kỳ giữa')!;
  const withPlan = await write(
    { op: 'plan', title: 'Kế hoạch giả', amount: '3500000', note: '' },
    middle,
  );
  await write(
    {
      op: 'link-plan',
      id: entered.id,
      revision: entered.revision,
      plan: withPlan.plans[0].id,
    },
    middle,
  );
  const withVoid = await write(expense('Dòng đã hủy', '60000', today, 'Phát sinh'), middle);
  const voided = withVoid.entries.find((row) => row.title === 'Dòng đã hủy')!;
  await write({ op: 'void', id: voided.id, revision: voided.revision }, middle);
  assert.deepEqual((await periodExpenseGroups(middle))?.groups, [
    { title: 'Chưa phân nhóm', sum: 3_000_000 },
  ]);
  await measure('-950000', '100000', today, middle);

  await openPeriod(middle, 2_100_000);
  const last = (await readLedger())!.selected._id.toHexString();
  await write(expense('Chi kỳ sau cùng ngày', '100000'), last);
  assert.equal((await periodReports(last)).selected?.expected, 2_000_000);
  assert.equal((await periodReports(last)).selected?.latest, null);
  const preview = await archivePreview(middle);
  assert.equal(preview.amount, 3_000_000);
  assert.equal(preview.transactions, 6);
  assert.equal(preview.plans, 1);
  assert.equal(preview.reconciliations, 1);
  assert.equal(preview.suggested, -50_000);
  const form = {
    discrepancy: '−50.000',
    future_fuel: '0',
    electricity: '400000',
    water: '',
    incidental: '100000',
  };
  await assert.rejects(archivePeriod(last, 0, randomUUID(), form), /kỳ đã đóng/);
  await write({ op: 'plan', title: 'Thay đổi sau xem trước', amount: '100000', note: '' }, middle);
  await assert.rejects(archivePeriod(middle, preview.revision, randomUUID(), form), /đã thay đổi/);

  const before = (await readLedger())!.book;
  const reportBefore = await periodReports(last);
  const firstBefore = await periodReports(first);
  const next = await archivePreview(middle);
  const request = randomUUID();
  const children = () => docs.countDocuments({ period_id: oid(middle) });
  const count = await children();
  // The final period update fails after writing carryovers and deleting the children.
  await db.command({
    collMod: 'book',
    validator: { status: { $ne: 'summary_only' } },
  });
  await assert.rejects(archivePeriod(middle, next.revision, request, form), /validation/);
  assert.equal(await children(), count);
  assert.equal(await docs.countDocuments({ carryovers: { $exists: true } }), 0);
  assert.deepEqual((await readLedger())!.book, before);
  await db.command({ collMod: 'book', validator: {} });

  await archivePeriod(middle, next.revision, request, form);
  await archivePeriod(middle, next.revision, request, form);
  assert.equal(await children(), 0);
  const archived = await docs.findOne({ _id: oid(middle) });
  assert.equal(archived?.status, 'summary_only');
  assert.equal(archived?.opening_liquid_balance, undefined);
  assert.equal(archived?.starts_on, undefined);
  assert.equal(archived?.ends_on, undefined);
  assert.equal((await readLedger(middlePeriod.month_label))!.selected._id.toHexString(), last);
  assert.equal((await periodReports(middle)).selected, null);
  assert.deepEqual(await periodExpenseGroups(middle), {
    month: middlePeriod.month_label, status: 'summary_only', total: 3_000_000, groups: [],
  });
  const reportAfter = await periodReports(last);
  assert.equal(reportAfter.totalExpense, reportBefore.totalExpense);
  assert.deepEqual(reportAfter.selected, reportBefore.selected);
  assert.deepEqual((await periodReports(first)).selected, firstBefore.selected);
  assert.deepEqual(reportAfter.rows.find((row) => row.id === middle)?.summary, {
    total_expense: 3_000_000,
    discrepancy: -50_000,
    future_fuel: 0,
    electricity: 400_000,
    water: null,
    incidental: 100_000,
  });
  const after = (await readLedger())!.book;
  assert.deepEqual(after.accounts, before.accounts);
  assert.deepEqual(after.debts, before.debts);
  assert.deepEqual(after.entries, before.entries);
  assert.equal(
    after.financeHistory.some((row) => row.period === middle),
    false,
  );
  await assert.rejects(write(expense('Ghi lại kỳ đã xóa', '100000'), middle), /không còn chi tiết/);
  await assert.rejects(
    write({ op: 'void', id: deposit.id, revision: deposit.revision }),
    /không đủ/,
  );

  const oldestPreview = await archivePreview(first);
  await archivePeriod(first, oldestPreview.revision, randomUUID(), {
    ...form,
    discrepancy: '',
  });
  assert.deepEqual((await periodReports(last)).selected, reportBefore.selected);
  assert.deepEqual((await readLedger())!.book.accounts, before.accounts);
  assert.deepEqual((await readLedger())!.book.debts, before.debts);
  assert.equal(
    await docs.countDocuments({
      type: 'transaction',
      amount: Long.fromNumber(100_000),
    }),
    1,
  );
});
