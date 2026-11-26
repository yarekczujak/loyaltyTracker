import {readFile, readdir} from 'node:fs/promises';

import type {Db} from './db.ts';

const DIR = new URL('../migrations/', import.meta.url);

/** runs the migrations not run yet, in the order of their names, each in its own transaction */
export async function migrate(db: Db) {
  await db.exec(
    'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
  );
  const done = new Set((await db.query<{name: string}>('select name from schema_migrations')).map(r => r.name));
  const names = (await readdir(DIR)).filter(f => f.endsWith('.sql')).sort();
  for (const name of names) {
    if (done.has(name)) {
      continue;
    }
    const sql = await readFile(new URL(name, DIR), 'utf8');
    await db.transaction(async tx => {
      await tx.exec(sql);
      await tx.query('insert into schema_migrations (name) values ($1)', [name]);
    });
  }
}
