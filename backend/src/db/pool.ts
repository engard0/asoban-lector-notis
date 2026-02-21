import { Pool } from 'pg';
import { config } from '../config';
import { logger } from '../config/logger';

export const pool = new Pool(
  config.db.connectionString
    ? { connectionString: config.db.connectionString, max: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 2000 }
    : {
        host: config.db.host,
        port: config.db.port,
        database: config.db.database,
        user: config.db.user,
        password: config.db.password,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 2000,
      }
);

pool.on('error', (err) => {
  logger.error('Unexpected pool error', err);
});

export async function query(text: string, params?: any[]) {
  const start = Date.now();
  const result = await pool.query(text, params);
  const duration = Date.now() - start;
  if (duration > 1000) {
    logger.warn('Slow query', { text: text.substring(0, 100), duration, rows: result.rowCount });
  }
  return result;
}

export async function getClient() {
  const client = await pool.connect();
  return client;
}
