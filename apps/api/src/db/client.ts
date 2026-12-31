import pg from 'pg';
import { env } from '../config/env.js';

/** Anything that can run a query: the pool, or one client inside a transaction. */
export type Db = Pick<pg.Pool, 'query'>;

export function createPool(): pg.Pool {
  return new pg.Pool({ connectionString: env.databaseUrl });
}

/** Commits if `work` succeeds, and rolls everything back if it throws. */
export async function withTransaction<T>(pool: pg.Pool, work: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
