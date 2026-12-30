import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { blank, summarize, type Change } from '../src/lib/book';
import { changeBook } from '../src/lib/book-store';
import { openPeriod, readLedger } from '../src/lib/ledger';
import { database } from '../src/lib/db';
import { vietnamDate } from '../src/lib/period';
import { savingsBook } from '../src/lib/savings-access';

test('Tiết kiệm, công nợ và số dư khớp sổ MongoDB', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replica.getUri();
  process.env.MONGODB_DB = 'fake_finance';
  process.env.MONGODB_COLLECTION = 'book';
  t.after(async () => {
    await globalThis.manageMoneyConnection?.then((client) => client.close());
    await replica.stop();
  });

  await openPeriod('', 1_000_000);
  const previous = (await readLedger())!;
  const first = previous.selected._id.toHexString();
  const db = await database();
  const yesterday = vietnamDate(new Date(Date.now() - 86400000));
  const today = vietnamDate();
  await db
    .collection('book')
    .updateOne({ _id: previous.selected._id }, { $set: { starts_on: yesterday } });
  const write = (change: Change, period = first, key = randomUUID()) =>
    changeBook({ period, key, change });
  const wallet = {
    op: 'account',
    name: 'Ngân hàng',
    kind: 'bank',
    initial: '1000000',
    start: yesterday,
    archive: false,
  } as const;
  const {
    accounts: [bank],
  } = await write(wallet);
  const {
    accounts: [, saving],
  } = await write({ ...wallet, name: 'Quỹ dự phòng', kind: 'savings', initial: '0' });
  const deposit = {
    op: 'save',
    line: { ...blank(yesterday, bank.id, 'transfer', saving.id), title: 'Gửi', amount: '300000' },
  } as const;
  await write(deposit);
  const withdrawn = await write({
    op: 'save',
    line: {
      ...deposit.line,
      date: today,
      account: saving.id,
      destination: bank.id,
      title: 'Rút',
      amount: '100000',
    },
  });
  assert.equal(withdrawn.accounts[1].balance, 200_000);
  await assert.rejects(
    write({
      op: 'save',
      line: {
        ...deposit.line,
        date: today,
        account: saving.id,
        destination: bank.id,
        title: 'Rút vượt',
        amount: '200001',
      },
    }),
    /không đủ/,
  );
  const deposited = withdrawn.entries.find((r) => r.title === 'Gửi')!;
  await assert.rejects(
    write({ op: 'void', id: deposited.id, revision: deposited.revision }),
    /không đủ/,
  );
  const interest = await write({
    op: 'save',
    line: {
      ...blank(today, bank.id, 'interest'),
      title: 'Nhận lãi',
      amount: '5000',
      savings: saving.id,
    },
  });
  assert.deepEqual(
    interest.accounts.map((a) => a.balance),
    [805_000, 200_000],
  );
  assert.deepEqual(summarize(interest.entries), { income: 5000, expense: 0 });
  assert.equal(interest.financeHistory.filter((r) => r.savings === saving.id).length, 1);
  const credited = await write({
    op: 'save',
    line: {
      ...blank(today, saving.id, 'interest'),
      title: 'Nhập lãi',
      amount: '2000',
      savings: saving.id,
    },
  });
  assert.equal(credited.accounts[1].balance, 202_000);
  assert.equal(summarize(credited.entries).income, 7000);
  const lockedBook = savingsBook(credited, false);
  assert.deepEqual(lockedBook.accounts.map((a) => a.id), [bank.id]);
  assert.equal(lockedBook.entries.length, 0);
  assert.equal(lockedBook.financeHistory.length, 0);
  assert.equal(lockedBook.totals.income, 7000);
  const writeLocked = (change: Change) => changeBook({ period: first, key: randomUUID(), change }, false);
  await assert.rejects(writeLocked(deposit), /mở khóa Tiết kiệm/);
  await assert.rejects(writeLocked({ op: 'void', id: deposited.id, revision: deposited.revision }), /mở khóa Tiết kiệm/);
  await assert.rejects(writeLocked({ ...wallet, id: saving.id, revision: saving.revision }), /mở khóa Tiết kiệm/);

  const old = {
    op: 'debt',
    mode: 'opening',
    direction: 'payable',
    counterparty: 'Nợ có sẵn',
    amount: '9000000',
    date: yesterday,
    account: '',
    note: '',
  } as const;
  const opened = await write(old);
  const initialDebt = opened.debts.find((d) => d.counterparty === old.counterparty)!;
  assert.equal(initialDebt.balance, 9_000_000);
  assert.equal(opened.accounts[0].balance, 805_000);
  assert.equal(opened.entries.length, credited.entries.length);
  const partial = {
    op: 'debt-entry',
    debt: initialDebt.id,
    date: today,
    amount: '1000000',
    account: bank.id,
    note: 'Trả một phần',
  } as const;
  const partialKey = randomUUID();
  const paid = await write(partial, first, partialKey);
  await write(partial, first, partialKey);
  assert.equal(paid.debts[0].balance, 8_000_000);
  assert.equal(paid.accounts[0].balance, -195_000);
  assert.equal((await readLedger())!.book.debts[0].balance, 8_000_000);
  const repayment = paid.entries.find((r) => r.debt === initialDebt.id)!;
  await assert.rejects(
    write({ ...partial, id: repayment.id, revision: repayment.revision, amount: '9100000' }),
    /vượt dư gốc/,
  );

  const loan = {
    ...old,
    mode: 'new',
    direction: 'receivable',
    counterparty: 'Cho vay mới',
    amount: '500000',
    date: yesterday,
    account: bank.id,
  } as const;
  const loanKey = randomUUID();
  const loanBook = await write(loan, first, loanKey);
  await write(loan, first, loanKey);
  const debt = loanBook.debts.find((d) => d.counterparty === loan.counterparty)!;
  const principal = loanBook.entries.find((r) => r.debt === debt.id)!;
  assert.equal(principal.kind, 'lend');
  assert.equal(loanBook.accounts[0].balance, -695_000);
  const receive = {
    op: 'debt-entry',
    debt: debt.id,
    date: today,
    amount: '200000',
    account: bank.id,
    note: '',
  } as const;
  const received = await write(receive);
  assert.equal(received.debts.find((d) => d.id === debt.id)?.balance, 300_000);
  await assert.rejects(write({ ...receive, amount: '350000' }), /vượt dư gốc/);
  await assert.rejects(
    write({ op: 'void', id: principal.id, revision: principal.revision }),
    /vượt dư gốc/,
  );

  await openPeriod(first, null);
  const next = (await readLedger())!.selected._id.toHexString();
  const races = await Promise.allSettled([write(receive, first), write(receive, next)]);
  assert.equal(races.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(races.filter((r) => r.status === 'rejected').length, 1);
  const settled = await write({ ...receive, amount: '100000' }, next);
  assert.equal(settled.debts.find((d) => d.id === debt.id)?.balance, 0);
  assert.equal(settled.debts.find((d) => d.id === debt.id)?.paid, 500_000);
  const finalReceipt = settled.entries.find((r) => r.amount === 100000)!;
  const reopened = await write(
    { op: 'void', id: finalReceipt.id, revision: finalReceipt.revision },
    next,
  );
  assert.equal(reopened.debts.find((d) => d.id === debt.id)?.balance, 100_000);
  assert.deepEqual(summarize(reopened.entries), { income: 0, expense: 0 });
  const history = (await readLedger(previous.selected.month_label))!.book;
  assert.deepEqual(summarize(history.entries), { income: 7000, expense: 0 });
  assert.equal(
    history.financeHistory.filter((r) => r.debt === debt.id && r.kind === 'lend').length,
    1,
  );
  const borrowed = await write(
    { ...loan, direction: 'payable', counterparty: 'Vay mới', date: today },
    next,
  );
  const payable = borrowed.debts.find((d) => d.counterparty === 'Vay mới')!;
  const borrowedEntry = borrowed.entries.find((r) => r.debt === payable.id)!;
  assert.equal(borrowedEntry.kind, 'borrow');
  assert.equal(borrowed.accounts[0].balance - reopened.accounts[0].balance, 500_000);
  const part = { ...partial, debt: payable.id, amount: '200000' };
  const repaid = await write(part, next);
  assert.equal(repaid.debts.find((d) => d.id === payable.id)?.balance, 300_000);
  const entry = repaid.entries.find((r) => r.kind === 'repay_principal')!;
  await assert.rejects(write({ ...part, amount: '350000' }, next), /vượt dư gốc/);
  await assert.rejects(
    write(
      { ...part, id: borrowedEntry.id, revision: borrowedEntry.revision, amount: '100000' },
      next,
    ),
    /vượt dư gốc/,
  );
  const edited = await write(
    { ...part, id: entry.id, revision: entry.revision, amount: '250000' },
    next,
  );
  assert.equal(edited.debts.find((d) => d.id === payable.id)?.balance, 250_000);
  assert.deepEqual(summarize(edited.entries), { income: 0, expense: 0 });
});
