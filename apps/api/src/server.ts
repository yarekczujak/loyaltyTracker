import {buildApp} from './app.ts';
import {pgDb} from './db.ts';
import {migrate} from './migrate.ts';

const {DATABASE_URL, PORT = '3000'} = process.env;
if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const db = pgDb(DATABASE_URL);
await migrate(db);
const app = buildApp({db, logger: true});
await app.listen({host: '0.0.0.0', port: Number(PORT)});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => {
    await app.close();
    await db.close();
    process.exit(0);
  });
}
