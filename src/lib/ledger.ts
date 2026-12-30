import 'server-only';
import { Long, ObjectId, type WithId } from 'mongodb';
import { database, ledger, readSnapshot } from './db';
import { vietnamDate, nextMonth } from './period';
import type { Summary } from './report';

export type Period = {
  type: 'period';
  month_label: string;
  starts_on: string;
  ends_on?: string;
  opening_liquid_balance?: Long;
  status: 'open' | 'closed' | 'summary_only';
  summary?: { [K in keyof Summary]: Long | Extract<Summary[K], null> };
  archive_request_id?: string;
  revision: number;
  created_at: Date;
  updated_at: Date;
};

import { loadBook } from './book-store';

export async function readPeriodBook(id: string) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) return null;
  const collection = await ledger<Period>();
  return readSnapshot(async (session) => {
    const period = await collection.findOne<WithId<Period>>(
      { _id: new ObjectId(id), type: 'period', status: { $in: ['open', 'closed'] } },
      { session },
    );
    return period && loadBook(period, session);
  });
}

export async function readLedger(label?: string) {
  const collection = await ledger<Period>();
  return readSnapshot(async (session) => {
    const periods = await collection
      .find<WithId<Period>>({ type: 'period', status: { $in: ['open', 'closed'] } }, { session })
      .sort({ month_label: -1 })
      .toArray();
    const open = periods.find((p) => p.status === 'open');
    const selected = periods.find((p) => p.month_label === label) ?? open;
    if (!selected) return null;

    return {
      selected,
      periods,
      isOpen: selected._id.equals(open?._id),
      book: await loadBook(selected, session),
    };
  });
}

// Only run on explicit confirmation. Opening the site or checking connectivity never writes.
export async function openPeriod(previousId: string, opening: number | null) {
  const collection = await ledger<Period>();
  await collection.createIndexes([
    { key: { month_label: 1 }, unique: true, partialFilterExpression: { type: 'period' } },
    {
      key: { status: 1 },
      unique: true,
      partialFilterExpression: { type: 'period', status: 'open' },
    },
  ]);
  const now = new Date();
  const today = vietnamDate(now);
  const { client } = await database();
  await client.withSession((session) =>
    session.withTransaction(async () => {
      let label = today.slice(0, 7);
      if (previousId) {
        const previous = await collection.findOneAndUpdate(
          { _id: new ObjectId(previousId), type: 'period', status: 'open' },
          { $set: { status: 'closed', ends_on: today, updated_at: now }, $inc: { revision: 1 } },
          { session, returnDocument: 'before' },
        );
        if (!previous) return;
        label = nextMonth(previous.month_label);
      } else if (
        await collection.findOne({ type: 'period' }, { session, projection: { _id: 1 } })
      ) {
        return;
      }

      await collection.insertOne(
        {
          type: 'period',
          month_label: label,
          starts_on: today,
          status: 'open',
          revision: 0,
          ...(opening === null ? {} : { opening_liquid_balance: Long.fromNumber(opening) }),
          created_at: now,
          updated_at: now,
        },
        { session },
      );
    }),
  );
}
