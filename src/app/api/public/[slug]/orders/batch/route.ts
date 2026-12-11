import { NextResponse } from "next/server";
import { getPublicOrdersBatch } from "@/lib/order-queries";
import { batchOrdersSchema } from "@/lib/validators/order";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "รูปแบบข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const parsed = batchOrdersSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "ข้อมูลรายการออเดอร์ไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const { slug } = await context.params;
    const orders = await getPublicOrdersBatch(slug, parsed.data.orders);
    return NextResponse.json({ orders }, { status: 200 });
  } catch (error) {
    console.error("POST /api/public/[slug]/orders/batch error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดประวัติออเดอร์ได้" },
      { status: 500 },
    );
  }
}
