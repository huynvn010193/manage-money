import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { blank, planReminders, summarize, summarizePlans, type Book, type Change } from '../src/lib/book';
import { changeBook } from '../src/lib/book-store';
import { database } from '../src/lib/db';
import { openPeriod, readLedger } from '../src/lib/ledger';
import { vietnamDate } from '../src/lib/period';

function available(book: Book) {
  const { income, expense } = summarize(book.entries);
  return (
    book.opening! + income - expense - summarizePlans(book.plans, book.entries).totals.remaining
  );
}

test('Nhắc dự tính còn phải chi trước một ngày theo giờ Việt Nam', () => {
  const draft = { title: 'Tiền điện', amount: 800_000, note: '', revision: 0 };
  const plans = [
    { ...draft, id: 'due', date: '2027-01-01' },
    { ...draft, id: 'partial', date: '2027-01-01' },
    { ...draft, id: 'paid', date: '2027-01-01' },
    { ...draft, id: 'today', date: '2026-12-31' },
    { ...draft, id: 'later', date: '2027-01-02' },
    { ...draft, id: 'undated' },
  ];
  const entry = { ...blank('2026-12-31', 'cash'), period: 'period', revision: 0 };
  const { items } = summarizePlans(plans, [
    { ...entry, id: 'part-payment', amount: 300_000, plan: 'partial' },
    { ...entry, id: 'full-payment', amount: 800_000, plan: 'paid' },
  ]);

  const beforeMidnight = planReminders(items, vietnamDate(new Date('2026-12-31T16:59:59Z')));
  assert.equal(beforeMidnight.date, '2027-01-01');
  assert.deepEqual(beforeMidnight.plans.map(({ id, remaining }) => [id, remaining]), [
    ['due', 800_000],
    ['partial', 500_000],
  ]);
  const afterMidnight = planReminders(items, vietnamDate(new Date('2026-12-31T17:00:00Z')));
  assert.equal(afterMidnight.date, '2027-01-02');
  assert.deepEqual(afterMidnight.plans.map(({ id }) => id), ['later']);
});

test('Dự tính theo kỳ: nhiều lần chi, chi vượt, đổi liên kết và hủy giao dịch', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replica.getUri();
  process.env.MONGODB_DB = 'fake_plans';
  process.env.MONGODB_COLLECTION = 'book';
  t.after(async () => {
    await globalThis.manageMoneyConnection?.then((client) => client.close());
    await replica.stop();
  });

  await openPeriod('', 2_000_000);
  const first = (await readLedger())!.selected;
  const period = first._id.toHexString();
  const today = vietnamDate();
  const write = (change: Change, key = randomUUID()) => changeBook({ period, key, change });
  const {
    accounts: [wallet],
  } = await write({
    op: 'account',
    kind: 'cash',
    name: 'Ví thử',
    start: today,
    initial: '2000000',
    archive: false,
  });
  const draft = { op: 'plan', title: 'Điện', amount: '800.000', note: 'Hóa đơn theo kỳ' } as const;
  await assert.rejects(write({ ...draft, amount: '0' }));
  await assert.rejects(write({ ...draft, date: '31/02/2027' }), /ngày dự tính hợp lệ/);
  const planRequest = randomUUID();
  const datedDraft = { ...draft, date: '15/01/2027' };
  const [created] = await Promise.all([write(datedDraft, planRequest), write(datedDraft, planRequest)]);
  const [plan] = created.plans;
  assert.equal(created.plans.length, 1);
  assert.equal(plan.date, '2027-01-15');
  assert.equal(created.accounts[0].balance, 2_000_000);
  assert.equal(available(created), 1_200_000);

  const expense = { ...blank(today, wallet.id), title: 'Thanh toán đợt 1', amount: '300000' };
  const firstExpense = await write({ op: 'save', line: expense });
  const a = firstExpense.entries[0];
  const link = { op: 'link-plan', id: a.id, revision: a.revision, plan: plan.id } as const;
  const linkRequest = randomUUID();
  const [linked] = await Promise.all([write(link, linkRequest), write(link, linkRequest)]);
  assert.equal(linked.accounts[0].balance, 1_700_000);
  assert.equal(available(linked), 1_200_000);
  assert.deepEqual(summarizePlans(linked.plans, linked.entries).totals, {
    planned: 800_000,
    paid: 300_000,
    remaining: 500_000,
    over: 0,
  });
  await assert.rejects(
    write({ op: 'cancel-plan', id: plan.id, revision: plan.revision }),
    /Gỡ liên kết/,
  );
  const refreshed = (await readLedger())!.book;
  assert.equal(refreshed.plans[0].date, '2027-01-15');
  assert.equal(refreshed.entries[0].plan, plan.id);
  assert.equal(refreshed.entries[0].revision, a.revision + 1);
  const voided = await write({ op: 'void', id: a.id, revision: refreshed.entries[0].revision });
  assert.equal(voided.accounts[0].balance, 2_000_000);
  assert.equal(summarizePlans(voided.plans, voided.entries).totals.remaining, 800_000);
  assert.equal(available(voided), 1_200_000);

  const separate = await write({ ...draft, title: 'Nước', amount: '200000' });
  const otherPlan = separate.plans.find((item) => item.id !== plan.id)!;
  assert.equal(otherPlan.date, undefined);
  const firstPaid = await write({ op: 'save', line: { ...expense, title: 'Chi lần một' } });
  const b = firstPaid.entries[0];
  await write({ op: 'link-plan', id: b.id, revision: b.revision, plan: plan.id });
  const secondPaid = await write({
    op: 'save',
    line: { ...expense, title: 'Chi lần hai', amount: '650000' },
  });
  const c = secondPaid.entries.find((entry) => entry.title === 'Chi lần hai')!;
  const over = await write({ op: 'link-plan', id: c.id, revision: c.revision, plan: plan.id });
  assert.deepEqual(summarizePlans(over.plans, over.entries).totals, {
    planned: 1_000_000,
    paid: 950_000,
    remaining: 200_000,
    over: 150_000,
  });
  assert.equal(summarize(over.entries).expense, 950_000);
  const row = over.entries.find((entry) => entry.id === c.id)!;
  const edited = await write({
    op: 'save',
    id: row.id,
    revision: row.revision,
    line: { ...expense, title: row.title, amount: '400000' },
  });
  assert.equal(edited.entries.find((entry) => entry.id === c.id)?.plan, plan.id);
  assert.equal(summarizePlans(edited.plans, edited.entries).totals.remaining, 300_000);
  const updated = await write({ ...draft, id: plan.id, revision: plan.revision, amount: '900000' });
  const changed = updated.plans.find((item) => item.id === plan.id)!;
  assert.equal(changed.date, '2027-01-15');
  assert.equal(summarizePlans(updated.plans, updated.entries).totals.remaining, 400_000);
  await assert.rejects(write({ ...draft, id: plan.id, revision: plan.revision }), /đã thay đổi/);

  const editDate = { ...draft, id: changed.id, revision: changed.revision, amount: '900000' };
  const moved = await write({ ...editDate, date: '18022027' });
  const movedPlan = moved.plans.find((item) => item.id === plan.id)!;
  assert.equal(movedPlan.date, '2027-02-18');
  const cleared = await write({ ...editDate, revision: movedPlan.revision, date: '' });
  const clearedPlan = cleared.plans.find((item) => item.id === plan.id)!;
  assert.equal(clearedPlan.date, undefined);
  assert.equal(available(cleared), available(updated));

  const outside = await write({
    op: 'save',
    line: { ...expense, title: 'Chi ngoài dự tính', amount: '50000' },
  });
  assert.equal(summarizePlans(outside.plans, outside.entries).totals.paid, 700_000);
  const receive = await write({
    op: 'save',
    line: { ...expense, kind: 'income', title: 'Tiền thu' },
  });
  const inRow = receive.entries.find((entry) => entry.kind === 'income')!;
  await assert.rejects(
    write({ op: 'link-plan', id: inRow.id, revision: inRow.revision, plan: plan.id }),
    /Chỉ khoản chi/,
  );
  const paidRows = receive.entries.filter((entry) => entry.plan === plan.id);
  for (const row of paidRows)
    await write({ op: 'link-plan', id: row.id, revision: row.revision, plan: null });
  const cancelled = await write({ op: 'cancel-plan', id: plan.id, revision: clearedPlan.revision });
  assert.equal(cancelled.plans.length, 1);
  assert.equal(cancelled.plans[0].id, otherPlan.id);
  assert.equal(summarize(cancelled.entries).expense, 750_000);
  assert.equal(cancelled.accounts[0].balance, 1_550_000);
  const latestReal = cancelled.entries.find((entry) => entry.id === paidRows[0].id)!;
  await assert.rejects(
    write({ op: 'link-plan', id: latestReal.id, revision: latestReal.revision, plan: plan.id }),
    /hiệu lực/,
  );
  const backdated = await write({
    op: 'save',
    id: latestReal.id,
    revision: latestReal.revision,
    line: { ...expense, title: latestReal.title, amount: String(latestReal.amount), date: '2000-01-01' },
  });
  const correctedDate = backdated.entries.find((entry) => entry.id === latestReal.id);
  assert.equal(correctedDate?.date, '2000-01-01');
  assert.equal(correctedDate?.period, period);
  assert.equal(backdated.accounts[0].balance, cancelled.accounts[0].balance + latestReal.amount);

  await openPeriod(period, null);
  const next = (await readLedger())!;
  assert.equal(next.book.plans.length, 0);
  const nextId = next.selected._id.toHexString();
  const nextExpense = await changeBook({
    period: nextId,
    key: randomUUID(),
    change: { op: 'save', line: expense },
  });
  const fromNext = nextExpense.entries[0];
  await assert.rejects(
    changeBook({
      period: nextId,
      key: randomUUID(),
      change: { op: 'link-plan', id: fromNext.id, revision: fromNext.revision, plan: otherPlan.id },
    }),
    /thuộc kỳ khác/,
  );
  const old = (await readLedger(first.month_label))!.book;
  assert.equal(old.plans.length, 1);
  assert.equal(summarize(old.entries).expense, 750_000);
  assert.equal(
    await (
      await database()
    )
      .collection('book')
      .countDocuments({ type: 'planned_expense', cancelled_at: { $exists: true } }),
    1,
  );
});
