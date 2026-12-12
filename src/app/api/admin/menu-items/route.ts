import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { invalidatePublicMenuCache } from "@/lib/cache";
import { categories, db, menuItems } from "@/lib/db";
import { toDecimalString, toSatang } from "@/lib/pricing";
import { menuItemCreateSchema } from "@/lib/validators/admin";
import {
  insertMenuOptionsBatch,
  loadAdminMenuItemById,
  loadAdminMenuItems,
  NO_STORE_HEADERS,
} from "./_helpers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const items = await loadAdminMenuItems(auth.admin.restaurant.id);
  return NextResponse.json(
    { items },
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

  const parsed = menuItemCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  // Verify category belongs to this restaurant
  const [cat] = await db
    .select({ id: categories.id })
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
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const itemValues = {
    restaurantId: auth.admin.restaurant.id,
    categoryId: parsed.data.categoryId,
    name: parsed.data.name,
    nameEn: parsed.data.nameEn?.trim() || null,
    description: parsed.data.description?.trim() || null,
    descriptionEn: parsed.data.descriptionEn?.trim() || null,
    imageUrl: parsed.data.imageUrl || null,
    basePrice: toDecimalString(toSatang(parsed.data.basePrice)),
    isAvailable: parsed.data.isAvailable,
    sortOrder: parsed.data.sortOrder,
  };

  let createdId: string;
  if (parsed.data.options.length === 0) {
    const [insertedItem] = await db
      .insert(menuItems)
      .values(itemValues)
      .returning({ id: menuItems.id });
    createdId = insertedItem.id;
  } else {
    createdId = await db.transaction(async (tx) => {
      const [insertedItem] = await tx
        .insert(menuItems)
        .values(itemValues)
        .returning({ id: menuItems.id });

      await insertMenuOptionsBatch(
        tx,
        auth.admin.restaurant.id,
        insertedItem.id,
        parsed.data.options,
      );

      return insertedItem.id;
    });
  }

  invalidatePublicMenuCache(auth.admin.restaurant.slug);

  const created = await loadAdminMenuItemById(
    auth.admin.restaurant.id,
    createdId,
  );

  return NextResponse.json(
    { item: created },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
