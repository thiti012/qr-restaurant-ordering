import { and, asc, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import {
  categories,
  db,
  menuItems,
  menuOptions,
  menuOptionValues,
} from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { toDecimalString, toSatang } from "@/lib/pricing";
import { menuItemCreateSchema } from "@/lib/validators/admin";

export const dynamic = "force-dynamic";

export async function loadAdminMenuItems(restaurantId: string) {
  const items = await db
    .select({
      id: menuItems.id,
      restaurantId: menuItems.restaurantId,
      categoryId: menuItems.categoryId,
      categoryName: categories.name,
      name: menuItems.name,
      description: menuItems.description,
      imageUrl: menuItems.imageUrl,
      basePrice: menuItems.basePrice,
      isAvailable: menuItems.isAvailable,
      sortOrder: menuItems.sortOrder,
      createdAt: menuItems.createdAt,
      updatedAt: menuItems.updatedAt,
    })
    .from(menuItems)
    .leftJoin(categories, eq(categories.id, menuItems.categoryId))
    .where(eq(menuItems.restaurantId, restaurantId))
    .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt));

  if (items.length === 0) return [];

  const itemIds = items.map((i) => i.id);
  const opts = await db
    .select()
    .from(menuOptions)
    .where(inArray(menuOptions.menuItemId, itemIds))
    .orderBy(asc(menuOptions.sortOrder), asc(menuOptions.createdAt));

  const optIds = opts.map((o) => o.id);
  const vals =
    optIds.length > 0
      ? await db
          .select()
          .from(menuOptionValues)
          .where(inArray(menuOptionValues.optionId, optIds))
          .orderBy(
            asc(menuOptionValues.sortOrder),
            asc(menuOptionValues.createdAt),
          )
      : [];

  const valsByOpt = new Map<
    string,
    Array<{
      id: string;
      optionId: string;
      name: string;
      priceDelta: number;
      isDefault: boolean;
      isAvailable: boolean;
      sortOrder: number;
    }>
  >();

  for (const v of vals) {
    const arr = valsByOpt.get(v.optionId) ?? [];
    arr.push({
      id: v.id,
      optionId: v.optionId,
      name: v.name,
      priceDelta: Number.parseFloat(v.priceDelta),
      isDefault: v.isDefault,
      isAvailable: v.isAvailable,
      sortOrder: v.sortOrder,
    });
    valsByOpt.set(v.optionId, arr);
  }

  const optsByItem = new Map<string, Array<Record<string, unknown>>>();
  for (const o of opts) {
    const arr = optsByItem.get(o.menuItemId) ?? [];
    arr.push({
      id: o.id,
      menuItemId: o.menuItemId,
      name: o.name,
      optionType: o.optionType,
      selectionType: o.selectionType,
      isRequired: o.isRequired,
      minSelect: o.minSelect,
      maxSelect: o.maxSelect,
      sortOrder: o.sortOrder,
      values: valsByOpt.get(o.id) ?? [],
    });
    optsByItem.set(o.menuItemId, arr);
  }

  return items.map((i) => ({
    ...i,
    basePrice: Number.parseFloat(i.basePrice),
    options: optsByItem.get(i.id) ?? [],
  }));
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const items = await loadAdminMenuItems(auth.admin.restaurant.id);
  return NextResponse.json({ items }, { status: 200 });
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
      { status: 400 },
    );
  }

  const parsed = menuItemCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  // Verify category belongs to this restaurant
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

  const createdId = await db.transaction(async (tx) => {
    const [insertedItem] = await tx
      .insert(menuItems)
      .values({
        restaurantId: auth.admin.restaurant.id,
        categoryId: parsed.data.categoryId,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        imageUrl: parsed.data.imageUrl || null,
        basePrice: toDecimalString(toSatang(parsed.data.basePrice)),
        isAvailable: parsed.data.isAvailable,
        sortOrder: parsed.data.sortOrder,
      })
      .returning({ id: menuItems.id });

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
          menuItemId: insertedItem.id,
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

    return insertedItem.id;
  });

  const allItems = await loadAdminMenuItems(auth.admin.restaurant.id);
  const created = allItems.find((i) => i.id === createdId);

  return NextResponse.json({ item: created }, { status: 201 });
}
