import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Long, ObjectId } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { blank, type Account, type AccountDeletion, type Change } from '../src/lib/book';
import { changeBook, previewAccountDeletion } from '../src/lib/book-store';
import { database } from '../src/lib/db';
import { openPeriod, readLedger } from '../src/lib/ledger';
import { vietnamDate } from '../src/lib/period';

test('Chỉ xóa tài khoản đã ngừng đủ điều kiện và xóa nguyên tử các giao dịch đã hủy', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replica.getUri();
  process.env.MONGODB_DB = 'fake_account_deletion';
  process.env.MONGODB_COLLECTION = 'book';
  t.after(async () => {
    await (await database()).client.close();
    await replica.stop();
  });

  const db = await database();
  const docs = db.collection('book');
  const today = vietnamDate();
  await openPeriod('', 0);
  const first = (await readLedger())!.selected;
  let period = first._id.toHexString();
  const write = (change: Change) => changeBook({ change, period, key: randomUUID() });
  const make = async (name: string, initial = '0') => {
    const book = await write({
      op: 'account',
      name,
      initial,
      kind: 'cash',
      archive: false,
      start: today,
    });
    return book.accounts.find((row) => row.name === name)!;
  };
  const stop = async (account: Account) => {
    const book = await write({
      op: 'account',
      id: account.id,
      revision: account.revision,
      name: account.name,
      kind: account.kind,
      archive: true,
      start: account.start,
      initial: String(account.initial),
    });
    return book.accounts.find((row) => row.id === account.id)!;
  };
  const remove = (data: Omit<AccountDeletion, 'name'>) => write({ op: 'delete-account', ...data });

  const active = await make('Ví còn dùng');
  await assert.rejects(remove({ ...active, voidedCount: 0 }), /ngừng sử dụng/);

  const positive = await stop(await make('Ví còn số dư', '10000'));
  await assert.rejects(previewAccountDeletion(positive.id), /số dư 0/);

  const balanced = await make('Ví có lịch sử');
  for (const kind of ['income', 'expense'] as const) {
    await write({
      op: 'save',
      line: { ...blank(today, balanced.id, kind), title: 'Giao dịch mẫu', amount: '75000' },
    });
  }
  const closedWithLiveRows = await stop(balanced);
  assert.equal(closedWithLiveRows.balance, 0);
  await assert.rejects(remove({ ...closedWithLiveRows, voidedCount: 0 }), /giao dịch chưa hủy/);

  const empty = await stop(await make('Ví chưa sử dụng'));
  const emptyPreview = await previewAccountDeletion(empty.id);
  assert.equal(emptyPreview.voidedCount, 0);
  await remove(emptyPreview);
  assert.equal(
    (await readLedger())!.book.accounts.some((row) => row.id === empty.id),
    false,
  );

  const candidate = await make('Ví cần dọn');
  const other = await make('Ví giữ nguyên', '100000');
  const transfer = await write({
    op: 'save',
    line: {
      ...blank(today, other.id, 'transfer', candidate.id),
      title: 'Chuyển thử',
      amount: '25000',
    },
  });
  const sent = transfer.entries.find((row) => row.title === 'Chuyển thử')!;
  await write({ op: 'void', id: sent.id, revision: sent.revision });

  await openPeriod(period, 0);
  const second = (await readLedger())!.selected;
  period = second._id.toHexString();
  const expense = await write({
    op: 'save',
    line: { ...blank(today, candidate.id), title: 'Khoản chi thử', amount: '30000' },
  });
  const spent = expense.entries.find((row) => row.title === 'Khoản chi thử')!;
  await write({ op: 'void', id: spent.id, revision: spent.revision });
  await stop(candidate);
  const preview = await previewAccountDeletion(candidate.id);
  assert.equal(preview.voidedCount, 2);
  await assert.rejects(remove({ ...preview, voidedCount: 1 }), /đã thay đổi/);
  await assert.rejects(remove({ ...preview, revision: preview.revision + 1 }), /đã thay đổi/);

  const ids = [candidate.id, sent.id, spent.id].map((id) => new ObjectId(id));
  const remaining = () => docs.countDocuments({ _id: { $in: ids } });
  const firstRevision = (await docs.findOne({ _id: first._id }))?.revision;
  const secondRevision = (await docs.findOne({ _id: second._id }))?.revision;
  await db.command({ collMod: 'book', validator: { type: { $ne: 'period' } } });
  await assert.rejects(remove(preview), /validation/);
  assert.equal(await remaining(), 3);
  assert.equal((await docs.findOne({ _id: first._id }))?.revision, firstRevision);
  await db.command({ collMod: 'book', validator: {} });

  const repeat = {
    period,
    key: randomUUID(),
    change: { op: 'delete-account', ...preview },
  } as const;
  await Promise.all([changeBook(repeat), changeBook(repeat)]);
  assert.equal(await remaining(), 0);
  assert.equal((await docs.findOne({ _id: first._id }))?.revision, firstRevision + 1);
  assert.equal((await docs.findOne({ _id: second._id }))?.revision, secondRevision + 1);
  const refreshed = (await readLedger())!.book;
  assert.equal(refreshed.accounts.find((row) => row.id === other.id)?.balance, 100_000);
  assert.equal((await readLedger(first.month_label))!.book.entries.length, 2);

  const carried = await stop(await make('Ví có số chuyển tiếp'));
  await docs.updateOne(
    { _id: new ObjectId(carried.id) },
    {
      $set: {
        carryovers: [{ month: first.month_label, date: today, net: Long.ZERO, floor: Long.ZERO }],
      },
    },
  );
  await assert.rejects(previewAccountDeletion(carried.id), /số dư chuyển tiếp/);

  const measured = await make('Ví đã đối soát');
  await write({ op: 'reconcile', date: today, actual: [{ account: measured.id, value: '0' }] });
  const closedMeasured = await stop(measured);
  await assert.rejects(remove({ ...closedMeasured, voidedCount: 0 }), /lịch sử đối soát/);
  assert.equal(await docs.countDocuments({ type: 'reconciliation' }), 1);
});
