import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, restaurants, users } from "@/lib/db";
import { getSessionCookieOptions, signSessionToken } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email("รูปแบบอีเมลไม่ถูกต้อง"),
  password: z.string().min(1, "กรุณากรอกรหัสผ่าน"),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`auth-login:${ip}`, 10, 15 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "พยายามเข้าสู่ระบบผิดพลาดบ่อยเกินไป กรุณารอสักครู่" },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "รูปแบบข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const [row] = await db
      .select({
        id: users.id,
        restaurantId: users.restaurantId,
        email: users.email,
        passwordHash: users.passwordHash,
        name: users.name,
        role: users.role,
        isActive: users.isActive,
        restaurantName: restaurants.name,
        restaurantSlug: restaurants.slug,
      })
      .from(users)
      .innerJoin(restaurants, eq(restaurants.id, users.restaurantId))
      .where(eq(users.email, emailNormalized))
      .limit(1);

    if (!row || !row.isActive) {
      return NextResponse.json(
        { error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 },
      );
    }

    const validPassword = await bcrypt.compare(
      parsed.data.password,
      row.passwordHash,
    );
    if (!validPassword) {
      return NextResponse.json(
        { error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 },
      );
    }

    const token = await signSessionToken({
      userId: row.id,
      restaurantId: row.restaurantId,
      email: row.email,
      name: row.name,
      role: row.role,
    });

    const response = NextResponse.json(
      {
        user: {
          id: row.id,
          restaurantId: row.restaurantId,
          email: row.email,
          name: row.name,
          role: row.role,
        },
        restaurant: {
          id: row.restaurantId,
          name: row.restaurantName,
          slug: row.restaurantSlug,
        },
      },
      { status: 200 },
    );

    const cookieOpts = getSessionCookieOptions(request);
    response.cookies.set(cookieOpts.name, token, cookieOpts);
    return response;
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถเข้าสู่ระบบได้" },
      { status: 500 },
    );
  }
}
