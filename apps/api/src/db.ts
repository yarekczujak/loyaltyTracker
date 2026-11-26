import pg from 'pg';

/** what the API needs of Postgres - pg on the server, PGlite (Postgres in memory) in the tests */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** several statements, no parameters (the migrations) */
  exec(sql: string): Promise<void>;
  transaction<R>(fn: (tx: Db) => Promise<R>): Promise<R>;
  close(): Promise<void>;
}

/** Postgres error codes the API answers to */
export const UNIQUE_VIOLATION = '23505';

export function isPgError(e: unknown, code: string) {
  return typeof e === 'object' && e !== null && (e as {code?: string}).code === code;
}

function over(client: pg.Pool | pg.PoolClient): Omit<Db, 'transaction' | 'close'> {
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows as T[],
    exec: async (sql: string) => {
      await client.query(sql);
    },
  };
}

export function pgDb(connectionString: string): Db {
  const pool = new pg.Pool({connectionString});
  return {
    ...over(pool),
    transaction: async fn => {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await fn({
          ...over(client),
          transaction: () => Promise.reject(new Error('nested transaction')),
          close: async () => {},
        });
        await client.query('commit');
        return result;
      } catch (e) {
        await client.query('rollback');
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
