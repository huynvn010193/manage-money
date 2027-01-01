import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { changeBook } from '../src/lib/book-store';
import { database } from '../src/lib/db';
import { readLedger, openPeriod } from '../src/lib/ledger';
import { blank, summarize, type Change, type Request } from '../src/lib/book';
import { vietnamDate } from '../src/lib/period';

test('Sổ theo kỳ: Enter, chuyển tiền, sửa, hủy và số dư', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => {
    const db = await database();
    await db.client.close();
    await replica.stop();
  });
  process.env.MONGODB_URI = replica.getUri();
  process.env.MONGODB_DB = 'fake_book';
  process.env.MONGODB_COLLECTION = 'entries';
  await openPeriod('', 1_000_000);
  const first = (await readLedger())!.selected;
  const period = first._id.toHexString();
  const date = vietnamDate();
  const request = (change: Change): Request => ({ period, key: randomUUID(), change });
  const write = (change: Change) => changeBook(request(change));
  const wallet = {
    op: 'account',
    name: 'Tiền mặt',
    kind: 'cash',
    initial: '1000000',
    start: date,
    archive: false,
  } as const;
  await write(wallet);
  const { accounts } = await write({ ...wallet, name: 'Ví', kind: 'wallet', initial: '0' });
  const [a, b] = accounts.map((a) => a.id);
  const line = { ...blank(date, a), title: 'Cơm trưa', amount: '100.000', group: 'Ăn uống' };
  await assert.rejects(write({ op: 'save', line: { ...line, amount: '-100' } }));
  await assert.rejects(write({ op: 'save', line: { ...line, date: '2026-02-30' } }));
  await assert.rejects(write({ op: 'save', line: { ...line, kind: 'transfer', destination: a } }));
  await write({
    op: 'save',
    line: { ...line, kind: 'income', amount: '500000', title: 'Thu thêm' },
  });
  const expense = request({ op: 'save', line });
  await Promise.all([changeBook(expense), changeBook(expense)]);
  const transfer = request({
    op: 'save',
    line: { ...line, kind: 'transfer', destination: b, amount: '200000', title: 'Qua ví' },
  });
  await changeBook(transfer);
  const book = await changeBook(transfer);
  assert.deepEqual(
    book.accounts.map((a) => a.balance),
    [1200000, 200000],
  );
  assert.deepEqual(summarize(book.entries), { income: 500000, expense: 100000 });
  assert.equal(book.entries.length, 3);
  const row = book.entries.find((r) => r.kind === 'expense')!;
  assert.equal(row.group, 'Ăn uống');
  assert.equal(row.highlighted, false);
  const mark = request({ op: 'highlight-expense', id: row.id, revision: row.revision, highlighted: true });
  await Promise.all([changeBook(mark), changeBook(mark)]);
  const marked = (await readLedger())!.book;
  const markedRow = marked.entries.find((r) => r.id === row.id)!;
  assert.equal(markedRow.highlighted, true);
  assert.equal(markedRow.revision, row.revision + 1);
  assert.deepEqual(marked.accounts, book.accounts);
  assert.deepEqual(summarize(marked.entries), summarize(book.entries));
  const moved = book.entries.find((r) => r.kind === 'transfer')!;
  await assert.rejects(
    write({ op: 'highlight-expense', id: moved.id, revision: moved.revision, highlighted: true }),
    /Chỉ khoản chi/,
  );
  const edit = {
    op: 'save',
    line: { ...line, amount: '35000' },
    id: row.id,
    revision: markedRow.revision,
  } as const;
  const corrected = await write(edit);
  assert.equal(summarize(corrected.entries).expense, 35000);
  const correctedRow = corrected.entries.find((r) => r.id === row.id)!;
  assert.equal(correctedRow.highlighted, true);
  await assert.rejects(
    write({ op: 'highlight-expense', id: row.id, revision: row.revision, highlighted: false }),
    /Dữ liệu đã thay đổi/,
  );
  const unmarked = await write({ op: 'highlight-expense', id: row.id, revision: correctedRow.revision, highlighted: false });
  assert.equal(unmarked.entries.find((r) => r.id === row.id)?.highlighted, false);
  assert.deepEqual(summarize(unmarked.entries), summarize(corrected.entries));
  await assert.rejects(write(edit));
  const cancel = request({ op: 'void', id: moved.id, revision: moved.revision });
  await changeBook(cancel);
  const cancelled = await changeBook(cancel);
  assert.deepEqual(
    cancelled.accounts.map((a) => a.balance),
    [1465000, 0],
  );
  const manual = await write({ op: 'opening', value: '900000' });
  assert.equal(manual.opening, 900000);
  assert.equal(manual.accounts[0].balance, 1465000);
  await openPeriod(period, null);
  const newPeriod = (await readLedger())!;
  assert.equal(newPeriod.book.entries.length, 0);
  assert.equal(newPeriod.book.accounts[0].balance, 1465000);
  await changeBook(request({ op: 'save', line }));
  assert.equal((await readLedger())!.book.entries.length, 0);
  assert.equal((await readLedger(first.month_label))!.book.entries.length, 3);
  const archived = await write({ ...wallet, id: a, revision: accounts[0].revision, archive: true });
  assert.ok(archived.accounts[0].archived);
  await assert.rejects(write({ op: 'save', line }));
  const c = (await database()).collection('entries');
  assert.equal(await c.countDocuments({ type: 'transaction' }), 4);
  const failed = await c.findOne({ type: 'transaction', kind: 'transfer' });
  assert.ok(failed?.voided_at);
});
