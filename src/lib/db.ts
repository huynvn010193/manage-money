import 'server-only';
import { MongoClient, type ClientSession, type Document } from 'mongodb';

declare global {
  var manageMoneyConnection: Promise<MongoClient> | undefined;
}

export async function database() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Thiếu MONGODB_URI trong .env.local.');

  if (!globalThis.manageMoneyConnection) {
    const client = new MongoClient(uri, {
      appName: 'manage-money',
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
    globalThis.manageMoneyConnection = client.connect().catch(async (error) => {
      globalThis.manageMoneyConnection = undefined;
      await client.close();
      throw error;
    });
  }
  return (await globalThis.manageMoneyConnection).db(process.env.MONGODB_DB || 'manage-money');
}

export async function ledger<T extends Document>() {
  const db = await database();
  return db.collection<T>(process.env.MONGODB_COLLECTION || 'manage-money');
}

export async function readSnapshot<T>(read: (session: ClientSession) => Promise<T>) {
  const { client } = await database();
  // Read journal rows and their replacements at the same point in time.
  return client.withSession({ snapshot: true }, read);
}
