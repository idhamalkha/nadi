import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.database.url,
  max: Number(process.env.DB_POOL_MAX || (process.env.VERCEL ? 1 : 5)),
  idleTimeoutMillis: 60000,
  keepAlive: true,
  connectionTimeoutMillis: 12000,
  application_name: 'nadi-api',
  statement_timeout: 20000,
});

pool.on('error', (err) => {
  console.warn(`Koneksi database terputus: ${err.message}`);
});

process.on('SIGTERM', async () => {
  await pool.end();
  process.exit(0);
});

export async function transaction<T>(
  callback: (client: pg.PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
