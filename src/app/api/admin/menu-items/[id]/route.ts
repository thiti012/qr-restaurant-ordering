import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import {
  categories,
  db,
  menuItems,
  menuOptions,
  menuOptionValues,
} from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { isValidUuid } from "@/lib/order-queries";
import { toDecimalString, toSatang } from "@/lib/pricing";
import { menuItemPatchSchema } from "@/lib/validators/admin";
import { loadAdminMenuItems } from "../route";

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

  const allItems = await loadAdminMenuItems(auth.admin.restaurant.id);
  const found = allItems.find((i) => i.id === id);
  if (!found) {
    return NextResponse.json({ error: "ไม่พบรายการอาหาร" }, { status: 404 });
  }

  return NextResponse.json({ item: found }, { status: 200 });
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

  await db.transaction(async (tx) => {
    await tx
      .update(menuItems)
      .set({
        ...(parsed.data.categoryId !== undefined
          ? { categoryId: parsed.data.categoryId }
          : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description }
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

      for (let optIdx = 0; optIdx < parsed.data.options.length; optIdx++) {
        const opt = parsed.data.options[optIdx];
        const maxSelect =
          opt.selectionType === "single" ? 1 : Math.max(1, opt.maxSelect);
        const minSelect = opt.isRequired
          ? Math.max(1, Math.min(opt.minSelect, maxSelect))
          : Math.min(opt.minSelect, maxSelect);

        const [insertedOpt] = await tx
          .insert(menuOptions)
          .values({
            restaurantId: auth.admin.restaurant.id,
            menuItemId: id,
            name: opt.name,
            optionType: opt.optionType,
            selectionType: opt.selectionType,
            isRequired: opt.isRequired,
            minSelect,
            maxSelect,
            sortOrder: opt.sortOrder ?? optIdx,
          })
          .returning({ id: menuOptions.id });

        for (let valIdx = 0; valIdx < opt.values.length; valIdx++) {
          const val = opt.values[valIdx];
          await tx.insert(menuOptionValues).values({
            optionId: insertedOpt.id,
            name: val.name,
            priceDelta: toDecimalString(toSatang(val.priceDelta)),
            isDefault: val.isDefault,
            isAvailable: val.isAvailable,
            sortOrder: val.sortOrder ?? valIdx,
          });
        }
      }
    }
  });

  const allItems = await loadAdminMenuItems(auth.admin.restaurant.id);
  const updated = allItems.find((i) => i.id === id);

  return NextResponse.json({ item: updated }, { status: 200 });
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

  return NextResponse.json({ deletedId: deleted.id }, { status: 200 });
}
