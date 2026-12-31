import pg from 'pg';
import { env } from '../config/env.js';

/** Anything that can run a query: the pool, or one client inside a transaction. */
export type Db = Pick<pg.Pool, 'query'>;

export function createPool(): pg.Pool {
  return new pg.Pool({ connectionString: env.databaseUrl });
}
