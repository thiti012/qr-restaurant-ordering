import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { categories, db, menuItems, menuOptions } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { invalidatePublicMenuCache } from "@/lib/cache";
import { ensureEnglishTranslationSchema } from "@/lib/ensure-schema";
import { isValidUuid } from "@/lib/order-queries";
import { toDecimalString, toSatang } from "@/lib/pricing";
import { menuItemPatchSchema } from "@/lib/validators/admin";
import {
  autoFillMenuItemPatchEnglish,
  insertMenuOptionsBatch,
  loadAdminMenuItemById,
  NO_STORE_HEADERS,
} from "../_helpers";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "รหัสไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    await ensureEnglishTranslationSchema();

    const found = await loadAdminMenuItemById(auth.admin.restaurant.id, id);
    if (!found) {
      return NextResponse.json({ error: "ไม่พบรายการอาหาร" }, { status: 404 });
    }

    return NextResponse.json(
      { item: found },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("GET /api/admin/menu-items/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการอาหารได้ กรุณาลองใหม่อีกครั้ง" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "รหัสไม่ถูกต้อง" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "รูปแบบข้อมูลไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  const parsed = menuItemPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  try {
    await ensureEnglishTranslationSchema();

    const [existing] = await db
      .select()
      .from(menuItems)
      .where(
        and(
          eq(menuItems.id, id),
          eq(menuItems.restaurantId, auth.admin.restaurant.id),
        ),
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรายการอาหาร" }, { status: 404 });
    }

    if (parsed.data.categoryId) {
      const [cat] = await db
        .select()
        .from(categories)
        .where(
          and(
            eq(categories.id, parsed.data.categoryId),
            eq(categories.restaurantId, auth.admin.restaurant.id),
          ),
        )
        .limit(1);
      if (!cat) {
        return NextResponse.json(
          { error: "ไม่พบหมวดหมู่ที่เลือก" },
          { status: 400 },
        );
      }
    }

    const autoEn = await autoFillMenuItemPatchEnglish(parsed.data, existing);

    await db.transaction(async (tx) => {
      await tx
        .update(menuItems)
        .set({
          ...(parsed.data.categoryId !== undefined
            ? { categoryId: parsed.data.categoryId }
            : {}),
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(autoEn.nameEn !== undefined ? { nameEn: autoEn.nameEn } : {}),
          ...(parsed.data.description !== undefined
            ? { description: parsed.data.description?.trim() || null }
            : {}),
          ...(autoEn.descriptionEn !== undefined
            ? { descriptionEn: autoEn.descriptionEn }
            : {}),
          ...(parsed.data.imageUrl !== undefined
            ? { imageUrl: parsed.data.imageUrl || null }
            : {}),
          ...(parsed.data.basePrice !== undefined
            ? { basePrice: toDecimalString(toSatang(parsed.data.basePrice)) }
            : {}),
          ...(parsed.data.isAvailable !== undefined
            ? { isAvailable: parsed.data.isAvailable }
            : {}),
          ...(parsed.data.sortOrder !== undefined
            ? { sortOrder: parsed.data.sortOrder }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(menuItems.id, id));

      if (parsed.data.options !== undefined) {
        await tx
          .delete(menuOptions)
          .where(
            and(
              eq(menuOptions.menuItemId, id),
              eq(menuOptions.restaurantId, auth.admin.restaurant.id),
            ),
          );

        await insertMenuOptionsBatch(
          tx,
          auth.admin.restaurant.id,
          id,
          autoEn.options ?? parsed.data.options,
        );
      }
    });

    invalidatePublicMenuCache(auth.admin.restaurant.slug);

    const updated = await loadAdminMenuItemById(auth.admin.restaurant.id, id);

    return NextResponse.json(
      { item: updated },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("PATCH /api/admin/menu-items/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกเมนูอาหารได้ กรุณาลองใหม่อีกครั้ง" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "รหัสไม่ถูกต้อง" }, { status: 400 });
  }

  const [deleted] = await db
    .delete(menuItems)
    .where(
      and(
        eq(menuItems.id, id),
        eq(menuItems.restaurantId, auth.admin.restaurant.id),
      ),
    )
    .returning({ id: menuItems.id });

  if (!deleted) {
    return NextResponse.json({ error: "ไม่พบรายการอาหาร" }, { status: 404 });
  }

  invalidatePublicMenuCache(auth.admin.restaurant.slug);

  return NextResponse.json(
    { deletedId: deleted.id },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
