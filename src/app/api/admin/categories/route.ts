import { asc, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { invalidatePublicMenuCache } from "@/lib/cache";
import { categories, db, menuItems } from "@/lib/db";
import { categoryInputSchema } from "@/lib/validators/admin";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const rows = await db
    .select({
      id: categories.id,
      restaurantId: categories.restaurantId,
      name: categories.name,
      nameEn: categories.nameEn,
      description: categories.description,
      descriptionEn: categories.descriptionEn,
      sortOrder: categories.sortOrder,
      isActive: categories.isActive,
      createdAt: categories.createdAt,
      updatedAt: categories.updatedAt,
      itemCount: sql<number>`count(${menuItems.id})::int`,
    })
    .from(categories)
    .leftJoin(menuItems, eq(menuItems.categoryId, categories.id))
    .where(eq(categories.restaurantId, auth.admin.restaurant.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.sortOrder), asc(categories.createdAt));

  return NextResponse.json(
    { categories: rows },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "รูปแบบข้อมูลไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = categoryInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const [created] = await db
    .insert(categories)
    .values({
      restaurantId: auth.admin.restaurant.id,
      name: parsed.data.name,
      nameEn: parsed.data.nameEn?.trim() || null,
      description: parsed.data.description?.trim() || null,
      descriptionEn: parsed.data.descriptionEn?.trim() || null,
      sortOrder: parsed.data.sortOrder,
      isActive: parsed.data.isActive,
    })
    .returning();

  invalidatePublicMenuCache(auth.admin.restaurant.slug);

  return NextResponse.json(
    { category: created },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
