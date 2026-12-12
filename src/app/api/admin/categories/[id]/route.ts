import { and, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { invalidatePublicMenuCache } from "@/lib/cache";
import { categories, db, menuItems } from "@/lib/db";
import { isValidUuid } from "@/lib/order-queries";
import { categoryPatchSchema } from "@/lib/validators/admin";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "รหัสไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "รูปแบบข้อมูลไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = categoryPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const [updated] = await db
    .update(categories)
    .set({
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.nameEn !== undefined
        ? { nameEn: parsed.data.nameEn?.trim() || null }
        : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description?.trim() || null }
        : {}),
      ...(parsed.data.descriptionEn !== undefined
        ? { descriptionEn: parsed.data.descriptionEn?.trim() || null }
        : {}),
      ...(parsed.data.sortOrder !== undefined
        ? { sortOrder: parsed.data.sortOrder }
        : {}),
      ...(parsed.data.isActive !== undefined
        ? { isActive: parsed.data.isActive }
        : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(categories.id, id),
        eq(categories.restaurantId, auth.admin.restaurant.id),
      ),
    )
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "ไม่พบหมวดหมู่นี้" },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  invalidatePublicMenuCache(auth.admin.restaurant.slug);

  return NextResponse.json(
    { category: updated },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "รหัสไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(menuItems)
    .where(
      and(
        eq(menuItems.categoryId, id),
        eq(menuItems.restaurantId, auth.admin.restaurant.id),
      ),
    );

  if (countRow && countRow.count > 0) {
    return NextResponse.json(
      {
        error: `ไม่สามารถลบหมวดหมู่ได้ เนื่องจากยังมีรายการอาหารอยู่ ${countRow.count} รายการ`,
      },
      { status: 409, headers: NO_STORE_HEADERS },
    );
  }

  const [deleted] = await db
    .delete(categories)
    .where(
      and(
        eq(categories.id, id),
        eq(categories.restaurantId, auth.admin.restaurant.id),
      ),
    )
    .returning();

  if (!deleted) {
    return NextResponse.json(
      { error: "ไม่พบหมวดหมู่นี้" },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  invalidatePublicMenuCache(auth.admin.restaurant.slug);

  return NextResponse.json(
    { deletedId: deleted.id },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
