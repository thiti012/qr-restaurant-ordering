import { NextRequest, NextResponse } from "next/server";
import { getPublicOrderById } from "@/lib/order-queries";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string; orderId: string }> },
) {
  try {
    const { slug, orderId } = await context.params;
    const token =
      request.nextUrl.searchParams.get("token") ??
      request.headers.get("x-order-token") ??
      "";

    const result = await getPublicOrderById(slug, orderId, token);
    if (result.status === "not_found") {
      return NextResponse.json(
        { error: "ไม่พบข้อมูลออเดอร์" },
        { status: 404 },
      );
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { error: "ไม่มีสิทธิ์เข้าถึงข้อมูลออเดอร์นี้" },
        { status: 403 },
      );
    }

    return NextResponse.json({ order: result.order }, { status: 200 });
  } catch (error) {
    console.error("GET /api/public/[slug]/orders/[orderId] error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลออเดอร์ได้" },
      { status: 500 },
    );
  }
}
