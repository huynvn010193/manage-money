import assert from 'node:assert/strict';
import test from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { readLedger, openPeriod } from '../src/lib/ledger';
import { database } from '../src/lib/db';
import { nextMonth } from '../src/lib/period';

test('Khởi tạo, bấm chuyển lặp và hoàn tác khi không mở được kỳ mới', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => {
    await globalThis.manageMoneyConnection?.then((c) => c.close());
    await replica.stop();
  });
  process.env.MONGODB_URI = replica.getUri();
  process.env.MONGODB_DB = 'test_money';
  process.env.MONGODB_COLLECTION = 'test_book';
  assert.equal(await readLedger(), null);
  await openPeriod('', 0);
  const first = (await readLedger())!.selected;
  assert.equal(Number(first.opening_liquid_balance), 0);
  const id = first._id.toHexString();
  await openPeriod(id, 1200000);
  await openPeriod(id, 1200000);
  const current = (await readLedger())!;
  assert.equal(current.periods.length, 2);
  assert.equal(current.selected.month_label, nextMonth(first.month_label));
  assert.equal((await readLedger(first.month_label))?.isOpen, false);

  const db = await database();
  await db.collection('test_book').insertOne({
    type: 'period',
    status: 'closed',
    month_label: nextMonth(current.selected.month_label),
  });
  await assert.rejects(openPeriod(current.selected._id.toHexString(), null));
  assert.ok((await readLedger())?.selected._id.equals(current.selected._id));
});
