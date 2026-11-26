import type {PGlite} from '@electric-sql/pglite';

import type {Db} from '../src/db.ts';

/** the Db over PGlite: a real Postgres in memory - no server needed */
export function pgliteDb(pg: PGlite): Db {
  const over = (q: Pick<PGlite, 'query' | 'exec'>): Omit<Db, 'transaction' | 'close'> => ({
    query: async <T>(sql: string, params: unknown[] = []) => (await q.query<T>(sql, params)).rows,
    exec: async (sql: string) => {
      await q.exec(sql);
    },
  });
  return {
    ...over(pg),
    transaction: fn =>
      pg.transaction(tx =>
        fn({...over(tx), transaction: () => Promise.reject(new Error('nested')), close: async () => {}}),
      ),
    close: () => pg.close(),
  };
}
