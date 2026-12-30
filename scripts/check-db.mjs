import { database, ledger } from '../src/lib/db.ts';

try {
  const db = await database();
  const collection = await ledger();
  await db.command({ ping: 1 });
  const name = collection.collectionName;
  if (!(await db.listCollections({ name }, { nameOnly: true }).hasNext())) {
    throw new Error('Collection chưa tồn tại.');
  }
  await collection.findOne({}, { projection: { _id: 1 } });
  console.log('Kết nối và đọc thành công: ' + collection.namespace);
} catch (error) {
  console.error(
    'Kiểm tra MongoDB thất bại. Kiểm tra cấu hình, quyền đọc và kết nối mạng.',
    error.code ?? error.name,
  );
  process.exitCode = 1;
} finally {
  const client = await globalThis.manageMoneyConnection?.catch(() => undefined);
  await client?.close();
}
