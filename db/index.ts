import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { loadEnvFileIfPresent } from "./env";

loadEnvFileIfPresent();

export type Database = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  __pgPool?: Pool;
  __drizzleDb?: Database;
};

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Please check .env.local or environment variables.",
    );
  }
  const isLocal =
    connectionString.includes("127.0.0.1") ||
    connectionString.includes("localhost");

  return new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

export function getPool(): Pool {
  if (!globalForDb.__pgPool) {
    globalForDb.__pgPool = createPool();
  }
  return globalForDb.__pgPool;
}

export function getDb(): Database {
  if (!globalForDb.__drizzleDb) {
    globalForDb.__drizzleDb = drizzle(getPool(), { schema });
  }
  return globalForDb.__drizzleDb;
}

export const pool = new Proxy({} as Pool, {
  get(_target, prop) {
    const real = getPool();
    const val = Reflect.get(real, prop, real);
    return typeof val === "function" ? val.bind(real) : val;
  },
});

export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const real = getDb();
    const val = Reflect.get(real, prop, real);
    return typeof val === "function" ? val.bind(real) : val;
  },
});
