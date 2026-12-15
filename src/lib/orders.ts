import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  orderItemOptions,
  orderItems,
  orders,
  restaurants,
  restaurantSettings,
  type OptionType,
  type SelectionType,
} from "../../db/schema";
import { runAfterResponse } from "./cache";
import { ensureEnglishTranslationSchema } from "./ensure-schema";
import { sendOrderLineNotification } from "./line";
import { getOrderDetailById, isValidUuid } from "./order-queries";
import type { OrderDTO } from "./order-types";
import { calculateLineTotal, toDecimalString, toSatang } from "./pricing";
import { getBangkokDateString } from "./time";
import type { CreateOrderInput } from "./validators/order";

export class OrderValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type TxMenuItemJson = {
  id: string;
  name: string;
  nameEn: string | null;
  basePrice: string;
  isAvailable: boolean;
};

type TxMenuOptionJson = {
  id: string;
  menuItemId: string;
  name: string;
  nameEn: string | null;
  optionType: OptionType;
  selectionType: SelectionType;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
};

type TxMenuOptionValueJson = {
  id: string;
  optionId: string;
  name: string;
  nameEn: string | null;
  priceDelta: string;
  isAvailable: boolean;
};

type OrderTxCteRow = {
  max_num: string | null;
  existing_order_id: string | null;
  items: TxMenuItemJson[] | string | null;
  options: TxMenuOptionJson[] | string | null;
  option_values: TxMenuOptionValueJson[] | string | null;
};

function parseJsonArray<T>(value: T[] | string | null | undefined): T[] {
  if (!value) return [];
  return typeof value === "string" ? (JSON.parse(value) as T[]) : value;
}

export async function createCustomerOrder(
  slug: string,
  input: CreateOrderInput,
): Promise<{ order: OrderDTO; reused: boolean }> {
  await ensureEnglishTranslationSchema();

  // Single preflight query: active restaurant + currency symbol + idempotency check
  const [preflight] = await db
    .select({
      restaurantId: restaurants.id,
      restaurantSlug: restaurants.slug,
      restaurantName: restaurants.name,
      restaurantNameEn: sql<string | null>`to_jsonb(${restaurants})->>'name_en'`,
      currencySymbol: restaurantSettings.currencySymbol,
      existingOrderId: orders.id,
    })
    .from(restaurants)
    .leftJoin(
      restaurantSettings,
      eq(restaurantSettings.restaurantId, restaurants.id),
    )
    .leftJoin(
      orders,
      and(
        eq(orders.restaurantId, restaurants.id),
        eq(orders.idempotencyKey, input.idempotencyKey),
      ),
    )
    .where(and(eq(restaurants.slug, slug), eq(restaurants.isActive, true)))
    .limit(1);

  if (!preflight) {
    throw new OrderValidationError("ไม่พบข้อมูลร้านอาหาร", 404);
  }

  if (preflight.existingOrderId) {
    const existing = await getOrderDetailById(preflight.existingOrderId);
    if (existing) {
      return { order: existing, reused: true };
    }
  }

  const requestedMenuIds = Array.from(
    new Set(input.items.map((i) => i.menuItemId)),
  );
  const validMenuIds = requestedMenuIds.filter(isValidUuid);
  if (validMenuIds.length === 0) {
    throw new OrderValidationError(
      "พบรายการอาหารที่ไม่มีอยู่ในร้าน กรุณารีเฟรชเมนู",
      400,
    );
  }

  const orderDate = getBangkokDateString();
  const restaurantId = preflight.restaurantId;
  const currencySymbol = preflight.currencySymbol ?? "฿";
  const menuIdList = sql.join(
    validMenuIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );

  const txResult = await db.transaction(async (tx) => {
    // Advisory transaction lock MUST execute as its own statement before reading
    // MAX(order_number) so PostgreSQL READ COMMITTED acquires a post-lock MVCC snapshot.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`${restaurantId}:${orderDate}`}))`,
    );

    // Single consolidated CTE read: max daily order number, concurrent idempotency
    // guard, and all referenced menu items, option groups, and option values.
    const cteResult = await tx.execute<OrderTxCteRow>(sql`
      WITH max_order AS (
        SELECT MAX(order_number::int)::text AS max_num
        FROM orders
        WHERE restaurant_id = ${restaurantId}::uuid
          AND order_date = ${orderDate}::date
      ),
      existing_idem AS (
        SELECT id AS existing_order_id
        FROM orders
        WHERE restaurant_id = ${restaurantId}::uuid
          AND idempotency_key = ${input.idempotencyKey}
        LIMIT 1
      ),
      matched_items AS (
        SELECT
          id,
          name,
          to_jsonb(menu_items)->>'name_en' AS name_en,
          base_price::text AS base_price,
          is_available
        FROM menu_items
        WHERE restaurant_id = ${restaurantId}::uuid
          AND id IN (${menuIdList})
      ),
      matched_options AS (
        SELECT
          id,
          menu_item_id,
          name,
          to_jsonb(menu_options)->>'name_en' AS name_en,
          option_type,
          selection_type,
          is_required,
          min_select,
          max_select,
          sort_order,
          created_at
        FROM menu_options
        WHERE restaurant_id = ${restaurantId}::uuid
          AND menu_item_id IN (${menuIdList})
      ),
      matched_values AS (
        SELECT
          mov.id,
          mov.option_id,
          mov.name,
          to_jsonb(mov)->>'name_en' AS name_en,
          mov.price_delta::text AS price_delta,
          mov.is_available
        FROM menu_option_values mov
        INNER JOIN matched_options mo
          ON mo.id = mov.option_id
      )
      SELECT
        (SELECT max_num FROM max_order) AS max_num,
        (SELECT existing_order_id FROM existing_idem) AS existing_order_id,
        COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', mi.id,
                'name', mi.name,
                'nameEn', mi.name_en,
                'basePrice', mi.base_price,
                'isAvailable', mi.is_available
              )
            )
            FROM matched_items mi
          ),
          '[]'::jsonb
        ) AS items,
        COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', mo.id,
                'menuItemId', mo.menu_item_id,
                'name', mo.name,
                'nameEn', mo.name_en,
                'optionType', mo.option_type,
                'selectionType', mo.selection_type,
                'isRequired', mo.is_required,
                'minSelect', mo.min_select,
                'maxSelect', mo.max_select
              )
              ORDER BY mo.sort_order ASC, mo.created_at ASC
            )
            FROM matched_options mo
          ),
          '[]'::jsonb
        ) AS options,
        COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', mv.id,
                'optionId', mv.option_id,
                'name', mv.name,
                'nameEn', mv.name_en,
                'priceDelta', mv.price_delta,
                'isAvailable', mv.is_available
              )
            )
            FROM matched_values mv
          ),
          '[]'::jsonb
        ) AS option_values
    `);

    const cteRow = cteResult.rows[0];
    if (cteRow?.existing_order_id) {
      return { kind: "reused" as const, orderId: cteRow.existing_order_id };
    }

    const prevMax = cteRow?.max_num ? Number.parseInt(cteRow.max_num, 10) : 0;
    const nextOrderNumber = String(prevMax + 1).padStart(3, "0");

    const dbItems = parseJsonArray<TxMenuItemJson>(cteRow?.items);
    const dbOptions = parseJsonArray<TxMenuOptionJson>(cteRow?.options);
    const dbOptionValues = parseJsonArray<TxMenuOptionValueJson>(
      cteRow?.option_values,
    );

    const itemMap = new Map(dbItems.map((i) => [i.id, i]));
    const optionsByItemId = new Map<string, TxMenuOptionJson[]>();
    for (const opt of dbOptions) {
      const list = optionsByItemId.get(opt.menuItemId) ?? [];
      list.push(opt);
      optionsByItemId.set(opt.menuItemId, list);
    }
    const valueById = new Map(dbOptionValues.map((v) => [v.id, v]));
    const optionById = new Map(dbOptions.map((o) => [o.id, o]));

    let subtotalSatang = 0;

    const preparedItems: Array<{
      id: string;
      menuItemId: string;
      itemNameSnapshot: string;
      itemNameEnSnapshot: string | null;
      basePriceSnapshot: string;
      optionsTotalSnapshot: string;
      unitPriceSnapshot: string;
      quantity: number;
      lineTotal: string;
      specialInstructions: string | null;
      options: Array<{
        id: string;
        optionId: string;
        optionValueId: string;
        optionNameSnapshot: string;
        optionNameEnSnapshot: string | null;
        optionTypeSnapshot: OptionType;
        valueNameSnapshot: string;
        valueNameEnSnapshot: string | null;
        priceDeltaSnapshot: string;
      }>;
    }> = [];

    for (const line of input.items) {
      const dbItem = itemMap.get(line.menuItemId);
      if (!dbItem) {
        throw new OrderValidationError(
          "พบรายการอาหารที่ไม่มีอยู่ในร้าน กรุณารีเฟรชเมนู",
          400,
        );
      }
      if (!dbItem.isAvailable) {
        throw new OrderValidationError(
          `ขออภัย "${dbItem.name}" หมดชั่วคราวแล้ว`,
          400,
        );
      }

      const uniqueValueIds = Array.from(new Set(line.optionValueIds));
      const itemOptionGroups = optionsByItemId.get(dbItem.id) ?? [];
      const selectedPerGroup = new Map<string, number>();
      const selectedSnapshots: Array<{
        id: string;
        optionId: string;
        optionValueId: string;
        optionNameSnapshot: string;
        optionNameEnSnapshot: string | null;
        optionTypeSnapshot: OptionType;
        valueNameSnapshot: string;
        valueNameEnSnapshot: string | null;
        priceDeltaSnapshot: string;
      }> = [];
      const optionDeltas: string[] = [];

      for (const valId of uniqueValueIds) {
        const valRow = valueById.get(valId);
        if (!valRow || !valRow.isAvailable) {
          throw new OrderValidationError(
            `ตัวเลือกที่เลือกสำหรับ "${dbItem.name}" ไม่พร้อมใช้งาน`,
            400,
          );
        }
        const optGroup = optionById.get(valRow.optionId);
        if (!optGroup || optGroup.menuItemId !== dbItem.id) {
          throw new OrderValidationError(
            `ตัวเลือกไม่ตรงกับรายการ "${dbItem.name}"`,
            400,
          );
        }

        const count = (selectedPerGroup.get(optGroup.id) ?? 0) + 1;
        selectedPerGroup.set(optGroup.id, count);
        optionDeltas.push(valRow.priceDelta);
        selectedSnapshots.push({
          id: crypto.randomUUID(),
          optionId: optGroup.id,
          optionValueId: valRow.id,
          optionNameSnapshot: optGroup.name,
          optionNameEnSnapshot: optGroup.nameEn ?? null,
          optionTypeSnapshot: optGroup.optionType,
          valueNameSnapshot: valRow.name,
          valueNameEnSnapshot: valRow.nameEn ?? null,
          priceDeltaSnapshot: toDecimalString(toSatang(valRow.priceDelta)),
        });
      }

      // Enforce option constraints (required/single/multiple min/max)
      for (const optGroup of itemOptionGroups) {
        const count = selectedPerGroup.get(optGroup.id) ?? 0;
        const requiredMin = optGroup.isRequired
          ? Math.max(1, optGroup.minSelect)
          : optGroup.minSelect;
        if (count < requiredMin) {
          throw new OrderValidationError(
            `กรุณาเลือก "${optGroup.name}" สำหรับเมนู "${dbItem.name}"`,
            400,
          );
        }
        if (optGroup.selectionType === "single" && count > 1) {
          throw new OrderValidationError(
            `"${optGroup.name}" ของ "${dbItem.name}" เลือกได้เพียง 1 รายการ`,
            400,
          );
        }
        if (count > optGroup.maxSelect) {
          throw new OrderValidationError(
            `"${optGroup.name}" ของ "${dbItem.name}" เลือกได้สูงสุด ${optGroup.maxSelect} รายการ`,
            400,
          );
        }
      }

      const linePrices = calculateLineTotal(
        dbItem.basePrice,
        optionDeltas,
        line.quantity,
      );
      subtotalSatang += linePrices.lineTotalSatang;

      preparedItems.push({
        id: crypto.randomUUID(),
        menuItemId: dbItem.id,
        itemNameSnapshot: dbItem.name,
        itemNameEnSnapshot: dbItem.nameEn ?? null,
        basePriceSnapshot: toDecimalString(toSatang(dbItem.basePrice)),
        optionsTotalSnapshot: toDecimalString(toSatang(linePrices.optionsTotal)),
        unitPriceSnapshot: toDecimalString(toSatang(linePrices.unitPrice)),
        quantity: line.quantity,
        lineTotal: toDecimalString(linePrices.lineTotalSatang),
        specialInstructions: line.specialInstructions?.trim() || null,
        options: selectedSnapshots,
      });
    }

    const totalStr = toDecimalString(subtotalSatang);
    const publicToken = crypto.randomBytes(24).toString("hex");

    const [insertedOrder] = await tx
      .insert(orders)
      .values({
        restaurantId,
        orderNumber: nextOrderNumber,
        orderDate,
        publicToken,
        idempotencyKey: input.idempotencyKey,
        tableNumber: input.tableNumber?.trim() || null,
        customerName: input.customerName?.trim() || null,
        customerNote: input.customerNote?.trim() || null,
        status: "pending",
        subtotalAmount: totalStr,
        totalAmount: totalStr,
        lineNotifyStatus: "pending",
      })
      .returning();

    const baseTime = insertedOrder.createdAt.getTime();
    const hasItemEn = preparedItems.some(
      (item) => item.itemNameEnSnapshot !== null,
    );

    await tx.insert(orderItems).values(
      preparedItems.map((item, itemIdx) => ({
        id: item.id,
        orderId: insertedOrder.id,
        menuItemId: item.menuItemId,
        itemNameSnapshot: item.itemNameSnapshot,
        ...(hasItemEn
          ? { itemNameEnSnapshot: item.itemNameEnSnapshot }
          : {}),
        basePriceSnapshot: item.basePriceSnapshot,
        optionsTotalSnapshot: item.optionsTotalSnapshot,
        unitPriceSnapshot: item.unitPriceSnapshot,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
        specialInstructions: item.specialInstructions,
        createdAt: new Date(baseTime + itemIdx),
      })),
    );

    const optionInsertRows = preparedItems.flatMap((item, itemIdx) =>
      item.options.map((opt, optIdx) => ({
        id: opt.id,
        orderItemId: item.id,
        optionId: opt.optionId,
        optionValueId: opt.optionValueId,
        optionNameSnapshot: opt.optionNameSnapshot,
        optionNameEnSnapshot: opt.optionNameEnSnapshot,
        optionTypeSnapshot: opt.optionTypeSnapshot,
        valueNameSnapshot: opt.valueNameSnapshot,
        valueNameEnSnapshot: opt.valueNameEnSnapshot,
        priceDeltaSnapshot: opt.priceDeltaSnapshot,
        createdAt: new Date(baseTime + itemIdx * 100 + optIdx),
      })),
    );

    if (optionInsertRows.length > 0) {
      const hasOptionEn = optionInsertRows.some(
        (row) =>
          row.optionNameEnSnapshot !== null || row.valueNameEnSnapshot !== null,
      );
      await tx.insert(orderItemOptions).values(
        optionInsertRows.map((row) => ({
          id: row.id,
          orderItemId: row.orderItemId,
          optionId: row.optionId,
          optionValueId: row.optionValueId,
          optionNameSnapshot: row.optionNameSnapshot,
          ...(hasOptionEn
            ? {
                optionNameEnSnapshot: row.optionNameEnSnapshot,
                valueNameEnSnapshot: row.valueNameEnSnapshot,
              }
            : {}),
          optionTypeSnapshot: row.optionTypeSnapshot,
          valueNameSnapshot: row.valueNameSnapshot,
          priceDeltaSnapshot: row.priceDeltaSnapshot,
          createdAt: row.createdAt,
        })),
      );
    }

    const orderDto: OrderDTO = {
      id: insertedOrder.id,
      restaurantId: insertedOrder.restaurantId,
      restaurantName: preflight.restaurantName,
      restaurantNameEn: preflight.restaurantNameEn ?? null,
      restaurantSlug: preflight.restaurantSlug,
      currencySymbol,
      orderNumber: insertedOrder.orderNumber,
      orderDate: insertedOrder.orderDate,
      publicToken: insertedOrder.publicToken,
      tableNumber: insertedOrder.tableNumber,
      customerName: insertedOrder.customerName,
      customerNote: insertedOrder.customerNote,
      status: insertedOrder.status,
      subtotalAmount: Number.parseFloat(insertedOrder.subtotalAmount),
      discountAmount: Number.parseFloat(insertedOrder.discountAmount ?? "0"),
      totalAmount: Number.parseFloat(insertedOrder.totalAmount),
      adjustmentNote: insertedOrder.adjustmentNote ?? null,
      adjustedByName: insertedOrder.adjustedByName ?? null,
      adjustedAt: insertedOrder.adjustedAt
        ? insertedOrder.adjustedAt.toISOString()
        : null,
      lineNotifyStatus: insertedOrder.lineNotifyStatus,
      lineNotifyError: insertedOrder.lineNotifyError,
      lineNotifyAttempts: insertedOrder.lineNotifyAttempts,
      lineNotifiedAt: insertedOrder.lineNotifiedAt
        ? insertedOrder.lineNotifiedAt.toISOString()
        : null,
      createdAt: insertedOrder.createdAt.toISOString(),
      updatedAt: insertedOrder.updatedAt.toISOString(),
      items: preparedItems.map((item) => ({
        id: item.id,
        menuItemId: item.menuItemId,
        itemNameSnapshot: item.itemNameSnapshot,
        itemNameEnSnapshot: item.itemNameEnSnapshot,
        basePriceSnapshot: Number.parseFloat(item.basePriceSnapshot),
        optionsTotalSnapshot: Number.parseFloat(item.optionsTotalSnapshot),
        unitPriceSnapshot: Number.parseFloat(item.unitPriceSnapshot),
        quantity: item.quantity,
        lineTotal: Number.parseFloat(item.lineTotal),
        isComped: false,
        compReason: null,
        specialInstructions: item.specialInstructions,
        options: item.options.map((opt) => ({
          id: opt.id,
          optionId: opt.optionId,
          optionValueId: opt.optionValueId,
          optionNameSnapshot: opt.optionNameSnapshot,
          optionNameEnSnapshot: opt.optionNameEnSnapshot,
          optionTypeSnapshot: opt.optionTypeSnapshot,
          valueNameSnapshot: opt.valueNameSnapshot,
          valueNameEnSnapshot: opt.valueNameEnSnapshot,
          priceDeltaSnapshot: Number.parseFloat(opt.priceDeltaSnapshot),
        })),
      })),
    };

    return { kind: "created" as const, order: orderDto };
  });

  if (txResult.kind === "reused") {
    const existing = await getOrderDetailById(txResult.orderId);
    if (!existing) {
      throw new OrderValidationError("ไม่พบข้อมูลออเดอร์", 404);
    }
    return { order: existing, reused: true };
  }

  const { order } = txResult;

  // Dispatch recoverable LINE notification post-response via Next.js after()
  // (awaits cleanly in Vitest outside request scope; 0ms blocking in production)
  await runAfterResponse(async () => {
    try {
      await sendOrderLineNotification(order.id, fetch, order);
    } catch (err) {
      console.error("Recoverable LINE notification error:", err);
    }
  });

  return { order, reused: false };
}
