import { and, asc, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { invalidatePublicMenuCache } from "@/lib/cache";
import { categories, db, menuItems } from "@/lib/db";
import { ensureEnglishTranslationSchema } from "@/lib/ensure-schema";
import { categoryReorderSchema } from "@/lib/validators/admin";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function PATCH(request: NextRequest) {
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

  const parsed = categoryReorderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลลำดับไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { orderedIds } = parsed.data;
  const orderedSet = new Set(orderedIds);
  if (orderedSet.size !== orderedIds.length) {
    return NextResponse.json(
      { error: "พบหมวดหมู่ซ้ำในลำดับที่ส่งมา" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await ensureEnglishTranslationSchema();

    const restaurantId = auth.admin.restaurant.id;
    const existingRows = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.restaurantId, restaurantId))
      .orderBy(asc(categories.sortOrder), asc(categories.createdAt));

    const existingSet = new Set(existingRows.map((r) => r.id));
    for (const id of orderedIds) {
      if (!existingSet.has(id)) {
        return NextResponse.json(
          { error: "พบหมวดหมู่ที่ไม่ถูกต้องหรือไม่ใช่ของร้านนี้" },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
    }

    const finalOrder = [
      ...orderedIds,
      ...existingRows
        .map((r) => r.id)
        .filter((id) => !orderedSet.has(id)),
    ];

    const now = new Date();
    await db.transaction(async (tx) => {
      for (let idx = 0; idx < finalOrder.length; idx++) {
        await tx
          .update(categories)
          .set({
            sortOrder: idx + 1,
            updatedAt: now,
          })
          .where(
            and(
              eq(categories.id, finalOrder[idx]),
              eq(categories.restaurantId, restaurantId),
            ),
          );
      }
    });

    invalidatePublicMenuCache(auth.admin.restaurant.slug);

    const updatedRows = await db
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
      .where(eq(categories.restaurantId, restaurantId))
      .groupBy(categories.id)
      .orderBy(asc(categories.sortOrder), asc(categories.createdAt));

    return NextResponse.json(
      { categories: updatedRows },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("PATCH /api/admin/categories/reorder error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกลำดับหมวดหมู่ได้ กรุณาลองใหม่อีกครั้ง" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
