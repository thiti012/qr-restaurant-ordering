import crypto from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  menuItems,
  menuOptions,
  menuOptionValues,
  orderItemOptions,
  orderItems,
  orders,
  restaurants,
} from "../../db/schema";
import { sendOrderLineNotification } from "./line";
import { hydrateOrders } from "./order-queries";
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

export async function createCustomerOrder(
  slug: string,
  input: CreateOrderInput,
): Promise<{ order: OrderDTO; reused: boolean }> {
  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(and(eq(restaurants.slug, slug), eq(restaurants.isActive, true)))
    .limit(1);

  if (!restaurant) {
    throw new OrderValidationError("ไม่พบข้อมูลร้านอาหาร", 404);
  }

  // Idempotency check
  const [existingByKey] = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.restaurantId, restaurant.id),
        eq(orders.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);

  if (existingByKey) {
    const [hydrated] = await hydrateOrders([existingByKey]);
    return { order: hydrated, reused: true };
  }

  const orderDate = getBangkokDateString();

  const createdOrderId = await db.transaction(async (tx) => {
    // Advisory transaction lock for sequential daily order numbering per restaurant
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`${restaurant.id}:${orderDate}`}))`,
    );

    const maxNumResult = await tx.execute<{ max_num: string | null }>(sql`
      SELECT MAX(order_number::int)::text AS max_num
      FROM orders
      WHERE restaurant_id = ${restaurant.id}
        AND order_date = ${orderDate}
    `);
    const prevMax = maxNumResult.rows[0]?.max_num
      ? Number.parseInt(maxNumResult.rows[0].max_num, 10)
      : 0;
    const nextOrderNumber = String(prevMax + 1).padStart(3, "0");

    // Fetch all referenced menu items & options
    const requestedMenuIds = Array.from(
      new Set(input.items.map((i) => i.menuItemId)),
    );
    const dbItems = await tx
      .select()
      .from(menuItems)
      .where(
        and(
          eq(menuItems.restaurantId, restaurant.id),
          inArray(menuItems.id, requestedMenuIds),
        ),
      );
    const itemMap = new Map(dbItems.map((i) => [i.id, i]));

    const dbOptions = await tx
      .select()
      .from(menuOptions)
      .where(
        and(
          eq(menuOptions.restaurantId, restaurant.id),
          inArray(menuOptions.menuItemId, requestedMenuIds),
        ),
      );
    const optionsByItemId = new Map<
      string,
      Array<typeof menuOptions.$inferSelect>
    >();
    for (const opt of dbOptions) {
      const list = optionsByItemId.get(opt.menuItemId) ?? [];
      list.push(opt);
      optionsByItemId.set(opt.menuItemId, list);
    }

    const optionIds = dbOptions.map((o) => o.id);
    const dbOptionValues =
      optionIds.length > 0
        ? await tx
            .select()
            .from(menuOptionValues)
            .where(inArray(menuOptionValues.optionId, optionIds))
        : [];
    const valueById = new Map(dbOptionValues.map((v) => [v.id, v]));
    const optionById = new Map(dbOptions.map((o) => [o.id, o]));

    let subtotalSatang = 0;

    const preparedItems: Array<{
      menuItemId: string;
      itemNameSnapshot: string;
      basePriceSnapshot: string;
      optionsTotalSnapshot: string;
      unitPriceSnapshot: string;
      quantity: number;
      lineTotal: string;
      specialInstructions: string | null;
      options: Array<{
        optionId: string;
        optionValueId: string;
        optionNameSnapshot: string;
        optionTypeSnapshot: typeof menuOptions.$inferSelect.optionType;
        valueNameSnapshot: string;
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
        optionId: string;
        optionValueId: string;
        optionNameSnapshot: string;
        optionTypeSnapshot: typeof menuOptions.$inferSelect.optionType;
        valueNameSnapshot: string;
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
          optionId: optGroup.id,
          optionValueId: valRow.id,
          optionNameSnapshot: optGroup.name,
          optionTypeSnapshot: optGroup.optionType,
          valueNameSnapshot: valRow.name,
          priceDeltaSnapshot: valRow.priceDelta,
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
        menuItemId: dbItem.id,
        itemNameSnapshot: dbItem.name,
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
        restaurantId: restaurant.id,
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
      .returning({ id: orders.id });

    for (const item of preparedItems) {
      const [insertedItem] = await tx
        .insert(orderItems)
        .values({
          orderId: insertedOrder.id,
          menuItemId: item.menuItemId,
          itemNameSnapshot: item.itemNameSnapshot,
          basePriceSnapshot: item.basePriceSnapshot,
          optionsTotalSnapshot: item.optionsTotalSnapshot,
          unitPriceSnapshot: item.unitPriceSnapshot,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          specialInstructions: item.specialInstructions,
        })
        .returning({ id: orderItems.id });

      if (item.options.length > 0) {
        await tx.insert(orderItemOptions).values(
          item.options.map((opt) => ({
            orderItemId: insertedItem.id,
            optionId: opt.optionId,
            optionValueId: opt.optionValueId,
            optionNameSnapshot: opt.optionNameSnapshot,
            optionTypeSnapshot: opt.optionTypeSnapshot,
            valueNameSnapshot: opt.valueNameSnapshot,
            priceDeltaSnapshot: opt.priceDeltaSnapshot,
          })),
        );
      }
    }

    return insertedOrder.id;
  });

  // Trigger recoverable LINE notification after commit (never loses order on error)
  try {
    await sendOrderLineNotification(createdOrderId);
  } catch (err) {
    console.error("Recoverable LINE notification error:", err);
  }

  const [finalRow] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, createdOrderId))
    .limit(1);
  const [hydrated] = await hydrateOrders([finalRow]);
  return { order: hydrated, reused: false };
}
