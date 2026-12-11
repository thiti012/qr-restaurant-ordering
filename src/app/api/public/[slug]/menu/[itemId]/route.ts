import { NextResponse } from "next/server";
import { getPublicMenuItemById } from "@/lib/menu-queries";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; itemId: string }> },
) {
  try {
    const { slug, itemId } = await context.params;
    const data = await getPublicMenuItemById(slug, itemId);
    if (!data) {
      return NextResponse.json(
        { error: "ไม่พบรายการอาหารนี้" },
        { status: 404 },
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/public/[slug]/menu/[itemId] error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายละเอียดอาหารได้" },
      { status: 500 },
    );
  }
}
