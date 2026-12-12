import { NextResponse } from "next/server";
import {
  menuTag,
  PUBLIC_MENU_REVALIDATE_SECONDS,
  restaurantTag,
} from "@/lib/cache";
import { getCachedPublicMenuItemById } from "@/lib/menu-queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; itemId: string }> },
) {
  try {
    const { slug, itemId } = await context.params;
    const data = await getCachedPublicMenuItemById(slug, itemId);
    if (!data) {
      return NextResponse.json(
        { error: "ไม่พบรายการอาหารนี้" },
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
    console.error("GET /api/public/[slug]/menu/[itemId] error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายละเอียดอาหารได้" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
