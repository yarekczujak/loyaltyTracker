import {PGlite} from '@electric-sql/pglite';
import type {TestProject} from 'vitest/node';

import {buildApp} from '../../api/src/app.ts';
import {migrate} from '../../api/src/migrate.ts';
import {createAdmin, seedTrollKebab} from '../../api/src/seed.ts';
import {pgliteDb} from '../../api/test/pglite.ts';

export const ADMIN = {email: 'admin@loyalty.pl', name: 'Admin', password: 'haslo-admina-1'};
export const OWNER = {email: 'wlasciciel@trollkebab.pl', password: 'tajne-haslo-1'};

declare module 'vitest' {
  export interface ProvidedContext {
    apiUrl: string;
  }
}

/** the real API over PGlite, on a free port; POST /__test/reset empties it and puts the admin and Troll Kebab in */
export default async function setup(project: TestProject) {
  const db = pgliteDb(new PGlite());
  await migrate(db);
  const app = buildApp({db});
  app.post('/__test/reset', async () => {
    await db.exec('truncate businesses, customers, staff_users restart identity cascade');
    await createAdmin(db, ADMIN);
    await seedTrollKebab(db, OWNER, {tillSecret: 'K7QX2'});
    return {ok: true};
  });
  // the customer's visits moved `days` back in time
  app.post<{Body: {code: string; days: number}}>('/__test/days-ago', async req => {
    await db.query(
      `update stamp_events set created_at = now() - make_interval(days => $2)
        where customer_id = (select id from customers where code = $1)`,
      [req.body.code, req.body.days],
    );
    return {ok: true};
  });
  const url = await app.listen({host: '127.0.0.1', port: 0});
  project.provide('apiUrl', url);
  return async () => {
    await app.close();
    await db.close();
  };
}
