import { NextResponse } from "next/server";
import { getSessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  const opts = getSessionCookieOptions(request, 0);
  response.cookies.set(SESSION_COOKIE_NAME, "", opts);
  return response;
}
