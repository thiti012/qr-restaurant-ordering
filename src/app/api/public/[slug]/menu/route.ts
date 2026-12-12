import { NextResponse } from "next/server";
import {
  menuTag,
  PUBLIC_MENU_REVALIDATE_SECONDS,
  restaurantTag,
} from "@/lib/cache";
import { getCachedPublicMenuBySlug } from "@/lib/menu-queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const data = await getCachedPublicMenuBySlug(slug);
    if (!data) {
      return NextResponse.json(
        { error: "ไม่พบข้อมูลร้านอาหาร" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": `public, s-maxage=${PUBLIC_MENU_REVALIDATE_SECONDS}, stale-while-revalidate=86400, durable`,
        "Netlify-Cache-Tag": `${menuTag(data.restaurant.slug)},${restaurantTag(data.restaurant.slug)}`,
      },
    });
  } catch (error) {
    console.error("GET /api/public/[slug]/menu error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลเมนูได้" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
