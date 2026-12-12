import { NextResponse } from "next/server";
import { normalizeDatabaseUrl, pool } from "@/lib/db";
import { ensureEnglishTranslationSchema } from "@/lib/ensure-schema";

export const dynamic = "force-dynamic";

type HostType =
  | "pooler_supabase"
  | "direct_supabase"
  | "supabase_other"
  | "localhost"
  | "other"
  | "invalid"
  | "missing";

function extractSafeCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const rec = err as { code?: unknown; cause?: { code?: unknown } };
  const candidate =
    typeof rec.code === "string"
      ? rec.code
      : typeof rec.cause?.code === "string"
        ? rec.cause.code
        : null;
  if (candidate && /^[A-Z0-9_]{2,40}$/.test(candidate)) {
    return candidate;
  }
  return null;
}

function classifyError(err: unknown, code: string | null): string {
  const msg = String((err as { message?: unknown })?.message ?? "");

  if (code === "42P01") return "missing_tables";
  if (
    code === "28P01" ||
    code === "28000" ||
    /password authentication failed/i.test(msg)
  ) {
    return "auth_failed";
  }
  if (
    (code === "XX000" || /tenant or user not found/i.test(msg)) &&
    /tenant or user not found/i.test(msg)
  ) {
    return "tenant_not_found";
  }
  if (code === "ENOTFOUND" || code === "ENETUNREACH" || code === "EAI_AGAIN") {
    return "dns_or_ipv6";
  }
  if (code === "ECONNREFUSED") return "connection_refused";
  if (code === "ETIMEDOUT" || /timeout/i.test(msg)) return "timeout";
  if (
    /self[- ]signed|certificate|ssl/i.test(msg) ||
    Boolean(code && code.includes("CERT"))
  ) {
    return "ssl_error";
  }
  if (/invalid url|cannot parse/i.test(msg)) return "invalid_url";

  return "db_error";
}

export async function GET() {
  const raw = process.env.DATABASE_URL ?? "";
  const trimmedRaw = raw.trim();
  const configured = trimmedRaw.length > 0;
  const hasEnvKeyPrefix = /^DATABASE_URL\s*=/i.test(trimmedRaw);

  let startsWithPostgres = false;
  let hasBracketPlaceholder = false;
  let atCount = 0;
  let hasWhitespaceInside = false;
  let urlParseOk = false;
  let hostType: HostType = configured ? "invalid" : "missing";
  let port: number | null = null;
  let usernameHasDot = false;
  let hasPassword = false;
  let hasDatabasePath = false;

  if (configured) {
    const { connectionString: cleaned } = normalizeDatabaseUrl(raw);
    startsWithPostgres =
      cleaned.startsWith("postgresql://") || cleaned.startsWith("postgres://");
    hasBracketPlaceholder =
      cleaned.includes("[") ||
      cleaned.includes("]") ||
      /YOUR[-_]PASSWORD/i.test(cleaned);
    atCount = (cleaned.match(/@/g) ?? []).length;
    hasWhitespaceInside = /\s/.test(cleaned);

    try {
      const parsed = new URL(cleaned);
      urlParseOk = true;
      const hostname = parsed.hostname;
      if (hostname.endsWith(".pooler.supabase.com")) {
        hostType = "pooler_supabase";
      } else if (
        hostname.startsWith("db.") &&
        hostname.endsWith(".supabase.co")
      ) {
        hostType = "direct_supabase";
      } else if (hostname.includes("supabase")) {
        hostType = "supabase_other";
      } else if (hostname === "localhost" || hostname === "127.0.0.1") {
        hostType = "localhost";
      } else {
        hostType = "other";
      }
      port = parsed.port ? Number(parsed.port) : null;
      usernameHasDot = parsed.username.includes(".");
      hasPassword = parsed.password.length > 0;
      hasDatabasePath = parsed.pathname.length > 1;
    } catch {
      urlParseOk = false;
      hostType = "invalid";
    }
  }

  let connected = false;
  let schemaReady = false;
  let englishColumnsReady = false;
  let restaurantCount: number | null = null;
  let errorCode: string | null = null;
  let errorCategory: string | null = configured ? null : "missing_env";

  if (configured) {
    try {
      await pool.query("SELECT 1");
      connected = true;

      const res = await pool.query<{ cnt: number }>(
        "SELECT count(*)::int AS cnt FROM restaurants",
      );
      schemaReady = true;
      restaurantCount = res.rows[0]?.cnt ?? 0;

      try {
        englishColumnsReady = await ensureEnglishTranslationSchema();
      } catch (enErr) {
        console.error("Health check EN schema ensure error:", enErr);
      }
    } catch (err) {
      errorCode = extractSafeCode(err);
      errorCategory = classifyError(err, errorCode);
      console.error("Health check DB error:", errorCode, errorCategory);
    }
  }

  const ok = connected && schemaReady;

  return NextResponse.json(
    {
      ok,
      db: {
        configured,
        hasEnvKeyPrefix,
        startsWithPostgres,
        hasBracketPlaceholder,
        atCount,
        hasWhitespaceInside,
        urlParseOk,
        hostType,
        port,
        usernameHasDot,
        hasPassword,
        hasDatabasePath,
        connected,
        schemaReady,
        englishColumnsReady,
        restaurantCount,
        errorCode,
        errorCategory,
      },
    },
    {
      status: ok ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
