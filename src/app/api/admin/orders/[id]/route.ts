import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import {
  db,
  menuItems,
  menuOptions,
  menuOptionValues,
  orderItemOptions,
  orderItems,
  orders,
  type OptionType,
} from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ensureEnglishTranslationSchema } from "@/lib/ensure-schema";
import { hydrateOrders, isValidUuid } from "@/lib/order-queries";
import { toDecimalString, toSatang } from "@/lib/pricing";
import { translateBatchThaiToEnglish } from "@/lib/translate";
import {
  updateOrderBillSchema,
  updateOrderStatusSchema,
} from "@/lib/validators/order";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "รหัสออเดอร์ไม่ถูกต้อง" }, { status: 400 });
  }

  await ensureEnglishTranslationSchema();

  const [row] = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.id, id),
        eq(orders.restaurantId, auth.admin.restaurant.id),
      ),
    )
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: "ไม่พบข้อมูลออเดอร์" }, { status: 404 });
  }

  const [hydrated] = await hydrateOrders([row]);
  return NextResponse.json(
    { order: hydrated },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "รหัสออเดอร์ไม่ถูกต้อง" }, { status: 400 });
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

  const parsed = updateOrderStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "สถานะออเดอร์ไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  await ensureEnglishTranslationSchema();

  const [updated] = await db
    .update(orders)
    .set({
      status: parsed.data.status,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(orders.id, id),
        eq(orders.restaurantId, auth.admin.restaurant.id),
      ),
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "ไม่พบข้อมูลออเดอร์" }, { status: 404 });
  }

  const [hydrated] = await hydrateOrders([updated]);
  return NextResponse.json(
    { order: hydrated },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

interface PreparedBillOption {
  optionId: string | null;
  optionValueId: string | null;
  optionNameSnapshot: string;
  optionNameEnSnapshot: string | null;
  optionTypeSnapshot: OptionType;
  valueNameSnapshot: string;
  valueNameEnSnapshot: string | null;
  priceDeltaSnapshot: string;
}

interface PreparedBillItem {
  id: string;
  menuItemId: string | null;
  itemNameSnapshot: string;
  itemNameEnSnapshot: string | null;
  basePriceSnapshot: string;
  optionsTotalSnapshot: string;
  unitPriceSnapshot: string;
  quantity: number;
  lineTotalSatang: number;
  lineTotal: string;
  isComped: boolean;
  compReason: string | null;
  specialInstructions: string | null;
  options: PreparedBillOption[];
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "รหัสออเดอร์ไม่ถูกต้อง" },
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

  const parsed = updateOrderBillSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลแก้ไขบิลไม่ถูกต้อง" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await ensureEnglishTranslationSchema();

    const restaurantId = auth.admin.restaurant.id;
    const [existingOrder] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.restaurantId, restaurantId)))
      .limit(1);

    if (!existingOrder) {
      return NextResponse.json(
        { error: "ไม่พบข้อมูลออเดอร์" },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    if (existingOrder.status === "cancelled") {
      return NextResponse.json(
        { error: "ไม่สามารถแก้ไขออเดอร์ที่ยกเลิกแล้วได้" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    if (
      existingOrder.status === "completed" &&
      auth.admin.user.role === "staff"
    ) {
      return NextResponse.json(
        { error: "เฉพาะเจ้าของร้านหรือผู้จัดการเท่านั้นที่แก้ไขบิลที่ปิดไปแล้วได้" },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    const existingItems = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, id));

    const existingItemIds = existingItems.map((i) => i.id);
    const existingOpts =
      existingItemIds.length > 0
        ? await db
            .select()
            .from(orderItemOptions)
            .where(inArray(orderItemOptions.orderItemId, existingItemIds))
        : [];

    const existingItemMap = new Map(existingItems.map((i) => [i.id, i]));
    const existingOptsByItemId = new Map<
      string,
      Array<typeof orderItemOptions.$inferSelect>
    >();
    for (const opt of existingOpts) {
      const list = existingOptsByItemId.get(opt.orderItemId) ?? [];
      list.push(opt);
      existingOptsByItemId.set(opt.orderItemId, list);
    }

    const requestedMenuIds = Array.from(
      new Set(
        parsed.data.items
          .filter((item) => item.kind === "menu")
          .map((item) => item.menuItemId),
      ),
    );

    const dbMenuMap = new Map<string, typeof menuItems.$inferSelect>();
    const dbOptionsByMenuId = new Map<
      string,
      Array<typeof menuOptions.$inferSelect>
    >();
    const dbOptionValueMap = new Map<
      string,
      typeof menuOptionValues.$inferSelect
    >();

    if (requestedMenuIds.length > 0) {
      const menuRows = await db
        .select()
        .from(menuItems)
        .where(
          and(
            eq(menuItems.restaurantId, restaurantId),
            inArray(menuItems.id, requestedMenuIds),
          ),
        );
      for (const m of menuRows) {
        dbMenuMap.set(m.id, m);
      }

      const optRows = await db
        .select()
        .from(menuOptions)
        .where(
          and(
            eq(menuOptions.restaurantId, restaurantId),
            inArray(menuOptions.menuItemId, requestedMenuIds),
          ),
        );
      const optIds: string[] = [];
      for (const opt of optRows) {
        optIds.push(opt.id);
        const list = dbOptionsByMenuId.get(opt.menuItemId) ?? [];
        list.push(opt);
        dbOptionsByMenuId.set(opt.menuItemId, list);
      }

      if (optIds.length > 0) {
        const valRows = await db
          .select()
          .from(menuOptionValues)
          .where(inArray(menuOptionValues.optionId, optIds));
        for (const v of valRows) {
          dbOptionValueMap.set(v.id, v);
        }
      }
    }

    // Batch translate any custom item Thai names when nameEn is omitted
    const customNameSlots = new Map<number, number>();
    const customTextsToTranslate: string[] = [];
    parsed.data.items.forEach((item, idx) => {
      if (
        item.kind === "custom" &&
        !item.nameEn?.trim() &&
        item.name.trim().length > 0
      ) {
        customNameSlots.set(idx, customTextsToTranslate.length);
        customTextsToTranslate.push(item.name.trim());
      }
    });

    let translatedCustomNames: Array<string | null> = [];
    if (customTextsToTranslate.length > 0) {
      try {
        const tr = await translateBatchThaiToEnglish(customTextsToTranslate);
        translatedCustomNames = tr.translations;
      } catch {
        translatedCustomNames = [];
      }
    }

    const preparedItems: PreparedBillItem[] = [];

    for (let idx = 0; idx < parsed.data.items.length; idx++) {
      const item = parsed.data.items[idx];

      if (item.kind === "existing") {
        const prev = existingItemMap.get(item.orderItemId);
        if (!prev) {
          return NextResponse.json(
            { error: "ไม่พบรายการอาหารเดิมในออเดอร์นี้" },
            { status: 400, headers: NO_STORE_HEADERS },
          );
        }

        const unitSatang =
          item.unitPriceOverride != null
            ? toSatang(item.unitPriceOverride)
            : toSatang(prev.unitPriceSnapshot);
        const lineTotalSatang = item.isComped
          ? 0
          : unitSatang * item.quantity;
        const prevOpts = existingOptsByItemId.get(prev.id) ?? [];

        preparedItems.push({
          id: crypto.randomUUID(),
          menuItemId: prev.menuItemId,
          itemNameSnapshot: prev.itemNameSnapshot,
          itemNameEnSnapshot: prev.itemNameEnSnapshot ?? null,
          basePriceSnapshot: prev.basePriceSnapshot,
          optionsTotalSnapshot: prev.optionsTotalSnapshot,
          unitPriceSnapshot: toDecimalString(unitSatang),
          quantity: item.quantity,
          lineTotalSatang,
          lineTotal: toDecimalString(lineTotalSatang),
          isComped: item.isComped,
          compReason: item.isComped
            ? item.compReason?.trim() || prev.compReason || "ร้านทำผิด / แถมฟรี"
            : null,
          specialInstructions:
            item.specialInstructions !== undefined
              ? item.specialInstructions?.trim() || null
              : prev.specialInstructions,
          options: prevOpts.map((o) => ({
            optionId: o.optionId,
            optionValueId: o.optionValueId,
            optionNameSnapshot: o.optionNameSnapshot,
            optionNameEnSnapshot: o.optionNameEnSnapshot ?? null,
            optionTypeSnapshot: o.optionTypeSnapshot,
            valueNameSnapshot: o.valueNameSnapshot,
            valueNameEnSnapshot: o.valueNameEnSnapshot ?? null,
            priceDeltaSnapshot: o.priceDeltaSnapshot,
          })),
        });
      } else if (item.kind === "menu") {
        const dbItem = dbMenuMap.get(item.menuItemId);
        if (!dbItem) {
          return NextResponse.json(
            { error: "ไม่พบเมนูที่เลือกในร้านนี้" },
            { status: 400, headers: NO_STORE_HEADERS },
          );
        }

        const itemOpts = dbOptionsByMenuId.get(dbItem.id) ?? [];
        const optGroupMap = new Map(itemOpts.map((o) => [o.id, o]));
        const selectedIds = Array.from(new Set(item.optionValueIds));
        const selectedCountByOptId = new Map<string, number>();
        let optionsTotalSatang = 0;
        const preparedOpts: PreparedBillOption[] = [];

        for (const valId of selectedIds) {
          const valRow = dbOptionValueMap.get(valId);
          if (!valRow) {
            return NextResponse.json(
              { error: `ไม่พบตัวเลือกที่เลือกสำหรับ "${dbItem.name}"` },
              { status: 400, headers: NO_STORE_HEADERS },
            );
          }
          const optGroup = optGroupMap.get(valRow.optionId);
          if (!optGroup) {
            return NextResponse.json(
              { error: `ตัวเลือกไม่ตรงกับเมนู "${dbItem.name}"` },
              { status: 400, headers: NO_STORE_HEADERS },
            );
          }
          const deltaSatang = toSatang(valRow.priceDelta);
          optionsTotalSatang += deltaSatang;
          selectedCountByOptId.set(
            optGroup.id,
            (selectedCountByOptId.get(optGroup.id) ?? 0) + 1,
          );
          preparedOpts.push({
            optionId: optGroup.id,
            optionValueId: valRow.id,
            optionNameSnapshot: optGroup.name,
            optionNameEnSnapshot: optGroup.nameEn ?? null,
            optionTypeSnapshot: optGroup.optionType,
            valueNameSnapshot: valRow.name,
            valueNameEnSnapshot: valRow.nameEn ?? null,
            priceDeltaSnapshot: toDecimalString(deltaSatang),
          });
        }

        for (const optGroup of itemOpts) {
          const count = selectedCountByOptId.get(optGroup.id) ?? 0;
          if (optGroup.isRequired && count === 0) {
            return NextResponse.json(
              {
                error: `กรุณาเลือก "${optGroup.name}" สำหรับเมนู "${dbItem.name}"`,
              },
              { status: 400, headers: NO_STORE_HEADERS },
            );
          }
          if (optGroup.selectionType === "single" && count > 1) {
            return NextResponse.json(
              {
                error: `"${optGroup.name}" ของ "${dbItem.name}" เลือกได้เพียง 1 รายการ`,
              },
              { status: 400, headers: NO_STORE_HEADERS },
            );
          }
          if (count > optGroup.maxSelect) {
            return NextResponse.json(
              {
                error: `"${optGroup.name}" ของ "${dbItem.name}" เลือกได้สูงสุด ${optGroup.maxSelect} รายการ`,
              },
              { status: 400, headers: NO_STORE_HEADERS },
            );
          }
        }

        const baseSatang = toSatang(dbItem.basePrice);
        const calculatedUnitSatang = baseSatang + optionsTotalSatang;
        const unitSatang =
          item.unitPriceOverride != null
            ? toSatang(item.unitPriceOverride)
            : calculatedUnitSatang;
        const lineTotalSatang = item.isComped
          ? 0
          : unitSatang * item.quantity;

        preparedItems.push({
          id: crypto.randomUUID(),
          menuItemId: dbItem.id,
          itemNameSnapshot: dbItem.name,
          itemNameEnSnapshot: dbItem.nameEn ?? null,
          basePriceSnapshot: toDecimalString(baseSatang),
          optionsTotalSnapshot: toDecimalString(optionsTotalSatang),
          unitPriceSnapshot: toDecimalString(unitSatang),
          quantity: item.quantity,
          lineTotalSatang,
          lineTotal: toDecimalString(lineTotalSatang),
          isComped: item.isComped,
          compReason: item.isComped
            ? item.compReason?.trim() || "ร้านทำผิด / แถมฟรี"
            : null,
          specialInstructions: item.specialInstructions?.trim() || null,
          options: preparedOpts,
        });
      } else {
        const unitSatang = toSatang(item.unitPrice);
        const lineTotalSatang = item.isComped
          ? 0
          : unitSatang * item.quantity;
        const slot = customNameSlots.get(idx);
        const resolvedNameEn =
          item.nameEn?.trim() ||
          (slot !== undefined ? translatedCustomNames[slot] : null) ||
          null;

        preparedItems.push({
          id: crypto.randomUUID(),
          menuItemId: null,
          itemNameSnapshot: item.name.trim(),
          itemNameEnSnapshot: resolvedNameEn,
          basePriceSnapshot: toDecimalString(unitSatang),
          optionsTotalSnapshot: "0.00",
          unitPriceSnapshot: toDecimalString(unitSatang),
          quantity: item.quantity,
          lineTotalSatang,
          lineTotal: toDecimalString(lineTotalSatang),
          isComped: item.isComped,
          compReason: item.isComped
            ? item.compReason?.trim() || "ร้านทำผิด / แถมฟรี"
            : null,
          specialInstructions: item.specialInstructions?.trim() || null,
          options: [],
        });
      }
    }

    const subtotalSatang = preparedItems.reduce(
      (sum, item) => sum + item.lineTotalSatang,
      0,
    );
    const requestedDiscountSatang = toSatang(parsed.data.discountAmount);
    const discountSatang = Math.min(requestedDiscountSatang, subtotalSatang);
    const totalSatang = subtotalSatang - discountSatang;
    const nextStatus = parsed.data.completeOrder
      ? "completed"
      : existingOrder.status;

    const updatedOrder = await db.transaction(async (tx) => {
      await tx.delete(orderItems).where(eq(orderItems.orderId, id));

      await tx.insert(orderItems).values(
        preparedItems.map((item) => ({
          id: item.id,
          orderId: id,
          menuItemId: item.menuItemId,
          itemNameSnapshot: item.itemNameSnapshot,
          itemNameEnSnapshot: item.itemNameEnSnapshot,
          basePriceSnapshot: item.basePriceSnapshot,
          optionsTotalSnapshot: item.optionsTotalSnapshot,
          unitPriceSnapshot: item.unitPriceSnapshot,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          isComped: item.isComped,
          compReason: item.compReason,
          specialInstructions: item.specialInstructions,
        })),
      );

      const optionInsertRows = preparedItems.flatMap((item) =>
        item.options.map((opt) => ({
          orderItemId: item.id,
          optionId: opt.optionId,
          optionValueId: opt.optionValueId,
          optionNameSnapshot: opt.optionNameSnapshot,
          optionNameEnSnapshot: opt.optionNameEnSnapshot,
          optionTypeSnapshot: opt.optionTypeSnapshot,
          valueNameSnapshot: opt.valueNameSnapshot,
          valueNameEnSnapshot: opt.valueNameEnSnapshot,
          priceDeltaSnapshot: opt.priceDeltaSnapshot,
        })),
      );

      if (optionInsertRows.length > 0) {
        await tx.insert(orderItemOptions).values(optionInsertRows);
      }

      const [updated] = await tx
        .update(orders)
        .set({
          subtotalAmount: toDecimalString(subtotalSatang),
          discountAmount: toDecimalString(discountSatang),
          totalAmount: toDecimalString(totalSatang),
          adjustmentNote: parsed.data.adjustmentNote?.trim() || null,
          adjustedByName: auth.admin.user.name,
          adjustedAt: new Date(),
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(
          and(eq(orders.id, id), eq(orders.restaurantId, restaurantId)),
        )
        .returning();

      return updated;
    });

    const [hydrated] = await hydrateOrders([updatedOrder]);
    return NextResponse.json(
      { order: hydrated },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("PUT /api/admin/orders/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกการแก้ไขบิลได้ กรุณาลองใหม่อีกครั้ง" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
