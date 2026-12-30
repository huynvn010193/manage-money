import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { blank, summarize, type Change } from '../src/lib/book';
import { changeBook } from '../src/lib/book-store';
import { database } from '../src/lib/db';
import { openPeriod, readLedger } from '../src/lib/ledger';
import { vietnamDate } from '../src/lib/period';
import {
  archivePeriod,
  archivePreview,
  periodReports,
  reconcileView,
} from '../src/lib/report-store';

test('Ghi ngày trước và sau kỳ riêng với số dư tại từng mốc', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replica.getUri();
  process.env.MONGODB_DB = 'fake_flexible_date';
  process.env.MONGODB_COLLECTION = 'book';
  t.after(async () => {
    await (await database()).client.close();
    await replica.stop();
  });

  const today = vietnamDate();
  const earlier = vietnamDate(new Date(Date.now() - 86_400_000));
  const later = vietnamDate(new Date(Date.now() + 2 * 86_400_000));
  await openPeriod('', 1_000_000);
  const first = (await readLedger())!.selected;
  const period = first._id.toHexString();
  const write = (change: Change) => changeBook({ change, period, key: randomUUID() });
  const initial = {
    op: 'account',
    name: 'Ngân hàng mẫu',
    kind: 'bank',
    start: today,
    initial: '1000000',
    archive: false,
  } as const;
  const {
    accounts: [bank],
  } = await write(initial);
  const {
    accounts: [, cash],
  } = await write({
    ...initial,
    name: 'Tiền mặt mẫu',
    kind: 'cash',
    start: earlier,
    initial: '100000',
  });
  const {
    accounts: [, , savings],
  } = await write({ ...initial, name: 'Quỹ mẫu', kind: 'savings' });

  await assert.rejects(
    write({
      op: 'save',
      line: {
        ...blank(later, bank.id, 'transfer', savings.id),
        title: 'Gửi tiết kiệm trước ngày',
        amount: '20000',
      },
    }),
    /Ngày giao dịch không hợp lệ/,
  );
  await write({
    op: 'save',
    line: {
      ...blank(earlier, bank.id),
      title: 'Chi trước mốc tài khoản',
      amount: '20000',
    },
  });
  await write({
    op: 'save',
    line: {
      ...blank(earlier, cash.id, 'income'),
      title: 'Thu trước mốc kỳ',
      amount: '40000',
    },
  });
  await write({
    op: 'save',
    line: {
      ...blank(later, bank.id),
      title: 'Chi ngày sau',
      amount: '100000',
    },
  });
  const saved = await write({
    op: 'save',
    line: {
      ...blank(later, bank.id, 'transfer', cash.id),
      title: 'Chuyển tiền ngày sau',
      amount: '50000',
    },
  });
  assert.deepEqual(summarize(saved.entries), { income: 40_000, expense: 120_000 });
  assert.ok(saved.entries.every((row) => row.period === period));
  assert.deepEqual(
    saved.accounts.map((row) => row.balance),
    [1_000_000, 140_000, 1_000_000],
  );
  assert.equal((await reconcileView(period, today)).book, 1_020_000);
  assert.equal((await periodReports(period)).selected?.expected, 920_000);

  await openPeriod(period, null);
  const successor = (await readLedger())!.selected._id.toHexString();
  assert.equal((await periodReports(successor)).selected?.liquidEnd, 1_140_000);
  const docs = (await database()).collection('book');
  // Give the following report a later end date, so its closing snapshot includes the future rows.
  await docs.updateOne(
    { type: 'period', month_label: (await readLedger())!.selected.month_label },
    {
      $set: { ends_on: later },
    },
  );
  assert.equal((await periodReports(successor)).selected?.liquidEnd, 1_040_000);
  const preview = await archivePreview(period);
  await archivePeriod(period, preview.revision, randomUUID(), {
    discrepancy: '',
    future_fuel: '',
    electricity: '',
    water: '',
    incidental: '',
  });
  assert.equal((await periodReports(successor)).selected?.liquidEnd, 1_040_000);
  assert.equal(
    (await periodReports(period)).rows.find((row) => row.id === period)?.summary.total_expense,
    120_000,
  );
  assert.deepEqual(
    (await readLedger())!.book.accounts.map((row) => row.balance),
    [1_000_000, 140_000, 1_000_000],
  );
});
