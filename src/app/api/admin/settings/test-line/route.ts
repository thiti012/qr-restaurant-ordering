import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { sendTestLineMessage } from "@/lib/line";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request, ["owner"]);
  if (!auth.ok) return auth.response;

  const result = await sendTestLineMessage(
    auth.admin.restaurant.id,
    auth.admin.restaurant.name,
  );

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error || "ส่งข้อความทดสอบ LINE ไม่สำเร็จ" },
      { status: 400 },
    );
  }

  return NextResponse.json(
    { ok: true, message: "ส่งข้อความทดสอบไปยัง LINE เรียบร้อยแล้ว" },
    { status: 200 },
  );
}
