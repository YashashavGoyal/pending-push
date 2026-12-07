import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index.js';
import { config } from '../config/env.js';

let client: postgres.Sql;

if (config.databaseUrl) {
  client = postgres(config.databaseUrl, {
    max: config.db.poolMax,
    idle_timeout: config.db.idleTimeoutSeconds,
    connect_timeout: config.db.connectTimeoutSeconds,
  });
} else if (config.nodeEnv === 'production') {
  throw new Error('CRITICAL: DATABASE_URL environment variable must be set in production.');
} else {
  // Fallback dummy for offline test initialization when mocked repositories are used
  client = postgres('postgres://localhost:5432/pending_push', { max: 1 });
}

export const db = drizzle(client, { schema });
export { client };
