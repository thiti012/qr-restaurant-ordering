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

export function normalizeDatabaseUrl(raw: string): {
  connectionString: string;
  isLocal: boolean;
} {
  let cleaned = raw.trim();
  if (/^DATABASE_URL\s*=\s*/i.test(cleaned)) {
    cleaned = cleaned.replace(/^DATABASE_URL\s*=\s*/i, "").trim();
  }
  if (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  let isLocal =
    cleaned.includes("127.0.0.1") || cleaned.includes("localhost");

  try {
    const parsed = new URL(cleaned);
    isLocal =
      parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
    if (!isLocal && parsed.searchParams.has("sslmode")) {
      parsed.searchParams.delete("sslmode");
      cleaned = parsed.toString();
    }
  } catch {
    // Keep cleaned string and fallback isLocal check if URL is malformed
  }

  return { connectionString: cleaned, isLocal };
}

function createPool(): Pool {
  const rawConnectionString = process.env.DATABASE_URL;
  if (!rawConnectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Please check .env.local or environment variables.",
    );
  }
  const { connectionString, isLocal } = normalizeDatabaseUrl(rawConnectionString);

  const poolInstance = new Pool({
    connectionString,
    max: isLocal ? 5 : 3,
    idleTimeoutMillis: 60_000,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
  poolInstance.on("error", (err) => {
    console.error("Unexpected PostgreSQL pool error:", err.message);
  });
  return poolInstance;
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
