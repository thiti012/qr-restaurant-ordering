import { and, eq } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "../../db";
import { restaurants, users, type UserRole } from "../../db/schema";

export const SESSION_COOKIE_NAME = "admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

export interface SessionPayload {
  userId: string;
  restaurantId: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthenticatedAdmin {
  user: {
    id: string;
    restaurantId: string;
    email: string;
    name: string;
    role: UserRole;
  };
  restaurant: {
    id: string;
    slug: string;
    name: string;
  };
}

function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET must be configured in production");
    }
    return new TextEncoder().encode("dev-only-jwt-secret-change-in-prod-12345");
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(
  payload: SessionPayload,
): Promise<string> {
  return new SignJWT({
    userId: payload.userId,
    restaurantId: payload.restaurantId,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getJwtSecretBytes());
}

export async function verifySessionToken(
  token: string,
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.restaurantId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      restaurantId: payload.restaurantId,
      email: payload.email,
      name: payload.name,
      role: payload.role as UserRole,
    };
  } catch {
    return null;
  }
}

function extractTokenFromCookieHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionFromRequest(
  request: Request | NextRequest,
): Promise<SessionPayload | null> {
  let token: string | null = null;
  if ("cookies" in request && typeof request.cookies?.get === "function") {
    token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  }
  if (!token) {
    token = extractTokenFromCookieHeader(request.headers.get("cookie"));
  }
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getCurrentServerAdmin(): Promise<AuthenticatedAdmin | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await verifySessionToken(token);
  if (!session) return null;
  return loadActiveAdminBySession(session);
}

async function loadActiveAdminBySession(
  session: SessionPayload,
): Promise<AuthenticatedAdmin | null> {
  const [row] = await db
    .select({
      userId: users.id,
      restaurantId: users.restaurantId,
      email: users.email,
      name: users.name,
      role: users.role,
      userActive: users.isActive,
      restName: restaurants.name,
      restSlug: restaurants.slug,
      restActive: restaurants.isActive,
    })
    .from(users)
    .innerJoin(restaurants, eq(restaurants.id, users.restaurantId))
    .where(and(eq(users.id, session.userId), eq(users.isActive, true)))
    .limit(1);

  if (!row || !row.userActive || !row.restActive) return null;

  return {
    user: {
      id: row.userId,
      restaurantId: row.restaurantId,
      email: row.email,
      name: row.name,
      role: row.role,
    },
    restaurant: {
      id: row.restaurantId,
      slug: row.restSlug,
      name: row.restName,
    },
  };
}

export async function requireAdmin(
  request: Request | NextRequest,
  allowedRoles?: UserRole[],
): Promise<
  | { ok: true; admin: AuthenticatedAdmin }
  | { ok: false; response: NextResponse }
> {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "กรุณาเข้าสู่ระบบผู้ดูแลก่อนดำเนินการ" },
        { status: 401 },
      ),
    };
  }

  const admin = await loadActiveAdminBySession(session);
  if (!admin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "บัญชีผู้ใช้ถูกปิดใช้งานหรือหมดอายุ" },
        { status: 401 },
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(admin.user.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "คุณไม่มีสิทธิ์ดำเนินการในส่วนนี้" },
        { status: 403 },
      ),
    };
  }

  return { ok: true, admin };
}

export function isHttpsRequest(request?: Request): boolean {
  if (!request) return process.env.NODE_ENV === "production";
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function getSessionCookieOptions(
  request?: Request,
  maxAge = SESSION_TTL_SECONDS,
) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
    secure: isHttpsRequest(request),
  };
}
