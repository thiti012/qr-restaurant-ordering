import { NextResponse } from "next/server";
import { getPublicMenuBySlug } from "@/lib/menu-queries";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const data = await getPublicMenuBySlug(slug);
    if (!data) {
      return NextResponse.json(
        { error: "ไม่พบข้อมูลร้านอาหาร" },
        { status: 404 },
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/public/[slug]/menu error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลเมนูได้" },
      { status: 500 },
    );
  }
}
