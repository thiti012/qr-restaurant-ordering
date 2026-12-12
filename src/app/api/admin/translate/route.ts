import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { translateBatchThaiToEnglish } from "@/lib/translate";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

const translateRequestSchema = z.object({
  texts: z.array(z.string().max(600)).min(1).max(60),
});

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rateLimit = checkRateLimit(
    `admin-translate:${auth.admin.user.id}`,
    30,
    60_000,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "เรียกใช้การแปลบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "รูปแบบข้อมูลไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = translateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลสำหรับแปลภาษาไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await translateBatchThaiToEnglish(parsed.data.texts);
  return NextResponse.json(result, { headers: NO_STORE_HEADERS });
}
