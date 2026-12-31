import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { GET, POST } from '../src/app/api/mobile/ledger/route';
import { blank, type Change } from '../src/lib/book';
import { changeBook } from '../src/lib/book-store';
import { database } from '../src/lib/db';
import { openPeriod, readLedger } from '../src/lib/ledger';
import type { MobileLedger } from '../src/lib/mobile-ledger';
import { vietnamDate } from '../src/lib/period';

test('API iPhone dùng chung sổ web, bỏ dữ liệu tiết kiệm và lưu đúng một lần khi gửi lại', async (t) => {
  const url = 'http://127.0.0.1:43137/api/mobile/ledger';
  const host = { host: '127.0.0.1:43137' };
  const send = (body: unknown, headers = {}) => POST(new Request(url, {
    method: 'POST',
    headers: { ...host, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }));

  assert.equal((await send({}, { origin: 'https://example.invalid', 'sec-fetch-site': 'cross-site' })).status, 404);
  assert.equal((await send({})).status, 400);
  assert.equal((await GET(new Request(url + '?month=2027-00', { headers: host }))).status, 400);

  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replica.getUri();
  process.env.MONGODB_DB = 'fake_mobile';
  process.env.MONGODB_COLLECTION = 'book';
  t.after(async () => {
    await (await database()).client.close();
    await replica.stop();
  });

  const today = vietnamDate();
  await openPeriod('', 600_000);
  const period = (await readLedger())!.selected._id.toHexString();
  const writeWeb = (change: Change) => changeBook({ key: randomUUID(), period, change });
  const wallet = { op: 'account', start: today, initial: '600000', archive: false } as const;
  let { accounts } = await writeWeb({ ...wallet, kind: 'cash', name: 'Tiền mặt mẫu' });
  const cash = accounts[0];
  ({ accounts } = await writeWeb({ ...wallet, kind: 'savings', name: 'Tiết kiệm mẫu' }));
  const saving = accounts.find((account) => account.kind === 'savings')!;

  const readMobile = async (): Promise<MobileLedger> => {
    const response = await GET(new Request(url, { headers: host }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    return response.json();
  };
  const before = await readMobile();
  assert.equal(before.period?.id, period);
  assert.equal(before.book?.balance, 600_000);
  assert.deepEqual(before.book?.accounts.map((account) => account.id), [cash.id]);

  const line = { ...blank(today, cash.id), title: 'Bữa trưa mẫu', amount: '25.000' };
  assert.equal((await send({
    period, key: randomUUID(), change: { op: 'save', line: { ...line, account: saving.id } },
  })).status, 422);
  const command = { period, key: randomUUID(), change: { op: 'save', line } };
  assert.equal((await send(command)).status, 200);
  assert.equal((await send(command)).status, 200);

  const web = (await readLedger())!.book;
  assert.equal(web.entries.length, 1);
  const [row] = web.entries;
  assert.equal(row.amount, 25_000);
  assert.equal((await readMobile()).book?.balance, 575_000);

  const edit = {
    period, key: randomUUID(),
    change: { op: 'save', id: row.id, revision: row.revision, line: { ...line, amount: '30.000' } },
  };
  assert.equal((await send(edit)).status, 200);
  assert.equal((await send({ ...edit, key: randomUUID() })).status, 422);
  const saved = (await readMobile()).book!.entries[0];
  assert.equal(saved.amount, 30_000);

  assert.equal((await send({
    period, key: randomUUID(), change: { op: 'void', id: saved.id, revision: saved.revision },
  })).status, 200);
  assert.equal((await readLedger())?.book.entries.length, 0);
  assert.equal((await readMobile()).book?.balance, 600_000);

  await writeWeb({ op: 'save', line: { ...line, kind: 'income', title: 'Thu trên web' } });
  assert.equal((await readMobile()).book?.totals.income, 25_000);
});
