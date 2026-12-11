import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireAdmin } from "@/lib/auth";
import { db, restaurantSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) return auth.response;

  const table = request.nextUrl.searchParams.get("table")?.trim() || "";
  const format =
    request.nextUrl.searchParams.get("format")?.toLowerCase() === "png"
      ? "png"
      : "svg";
  const download = request.nextUrl.searchParams.get("download") === "1";

  const [settings] = await db
    .select()
    .from(restaurantSettings)
    .where(eq(restaurantSettings.restaurantId, auth.admin.restaurant.id))
    .limit(1);

  const origin =
    settings?.qrBaseUrl?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    request.nextUrl.origin;

  const baseUrl = origin.replace(/\/+$/, "");
  const pathUrl = `${baseUrl}/r/${auth.admin.restaurant.slug}`;
  const targetUrl = table
    ? `${pathUrl}?table=${encodeURIComponent(table)}`
    : pathUrl;

  const safeTableName = table
    ? `table-${table.replace(/[^a-zA-Z0-9_-]/g, "")}`
    : "main-menu";

  if (format === "png") {
    const pngBuffer = await QRCode.toBuffer(targetUrl, {
      type: "png",
      width: 640,
      margin: 2,
      color: {
        dark: "#1f1a17",
        light: "#ffffff",
      },
    });
    const headers: Record<string, string> = {
      "Content-Type": "image/png",
      "X-QR-Target-URL": targetUrl,
    };
    if (download) {
      headers["Content-Disposition"] =
        `attachment; filename="qr-${auth.admin.restaurant.slug}-${safeTableName}.png"`;
    }
    return new NextResponse(new Uint8Array(pngBuffer), { status: 200, headers });
  }

  const svg = await QRCode.toString(targetUrl, {
    type: "svg",
    width: 400,
    margin: 2,
    color: {
      dark: "#1f1a17",
      light: "#ffffff",
    },
  });

  const headers: Record<string, string> = {
    "Content-Type": "image/svg+xml; charset=utf-8",
    "X-QR-Target-URL": targetUrl,
  };
  if (download) {
    headers["Content-Disposition"] =
      `attachment; filename="qr-${auth.admin.restaurant.slug}-${safeTableName}.svg"`;
  }

  return new NextResponse(svg, { status: 200, headers });
}
