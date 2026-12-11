import { NextResponse } from "next/server";
import { createCustomerOrder, OrderValidationError } from "@/lib/orders";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createOrderSchema } from "@/lib/validators/order";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`public-order:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "ส่งคำสั่งซื้อบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" },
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

    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message || "ข้อมูลคำสั่งซื้อไม่ครบถ้วน",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const { slug } = await context.params;
    const { order, reused } = await createCustomerOrder(slug, parsed.data);

    return NextResponse.json({ order, reused }, { status: reused ? 200 : 201 });
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    console.error("POST /api/public/[slug]/orders error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกคำสั่งซื้อได้ กรุณาลองใหม่" },
      { status: 500 },
    );
  }
}
