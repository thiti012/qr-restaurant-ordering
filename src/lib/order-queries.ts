import crypto from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import {
  orderItemOptions,
  orderItems,
  orders,
  restaurants,
  restaurantSettings,
} from "../../db/schema";
import type {
  OrderDTO,
  OrderItemDTO,
  OrderItemOptionDTO,
} from "./order-types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function timingSafeTokenEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function hydrateOrders(
  rawOrders: Array<typeof orders.$inferSelect>,
): Promise<OrderDTO[]> {
  if (rawOrders.length === 0) return [];

  const restaurantIds = Array.from(
    new Set(rawOrders.map((o) => o.restaurantId)),
  );
  const restRows = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      slug: restaurants.slug,
      currencySymbol: restaurantSettings.currencySymbol,
    })
    .from(restaurants)
    .leftJoin(
      restaurantSettings,
      eq(restaurantSettings.restaurantId, restaurants.id),
    )
    .where(inArray(restaurants.id, restaurantIds));

  const restMap = new Map(restRows.map((r) => [r.id, r]));

  const orderIds = rawOrders.map((o) => o.id);
  const rawItems = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds))
    .orderBy(asc(orderItems.createdAt));

  const itemIds = rawItems.map((i) => i.id);
  const rawOptions =
    itemIds.length > 0
      ? await db
          .select()
          .from(orderItemOptions)
          .where(inArray(orderItemOptions.orderItemId, itemIds))
          .orderBy(asc(orderItemOptions.createdAt))
      : [];

  const optionsByItem = new Map<string, OrderItemOptionDTO[]>();
  for (const opt of rawOptions) {
    const list = optionsByItem.get(opt.orderItemId) ?? [];
    list.push({
      id: opt.id,
      optionId: opt.optionId,
      optionValueId: opt.optionValueId,
      optionNameSnapshot: opt.optionNameSnapshot,
      optionTypeSnapshot: opt.optionTypeSnapshot,
      valueNameSnapshot: opt.valueNameSnapshot,
      priceDeltaSnapshot: Number.parseFloat(opt.priceDeltaSnapshot),
    });
    optionsByItem.set(opt.orderItemId, list);
  }

  const itemsByOrder = new Map<string, OrderItemDTO[]>();
  for (const item of rawItems) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push({
      id: item.id,
      menuItemId: item.menuItemId,
      itemNameSnapshot: item.itemNameSnapshot,
      basePriceSnapshot: Number.parseFloat(item.basePriceSnapshot),
      optionsTotalSnapshot: Number.parseFloat(item.optionsTotalSnapshot),
      unitPriceSnapshot: Number.parseFloat(item.unitPriceSnapshot),
      quantity: item.quantity,
      lineTotal: Number.parseFloat(item.lineTotal),
      specialInstructions: item.specialInstructions,
      options: optionsByItem.get(item.id) ?? [],
    });
    itemsByOrder.set(item.orderId, list);
  }

  return rawOrders.map((o) => {
    const rest = restMap.get(o.restaurantId);
    return {
      id: o.id,
      restaurantId: o.restaurantId,
      restaurantName: rest?.name,
      restaurantSlug: rest?.slug,
      currencySymbol: rest?.currencySymbol ?? "฿",
      orderNumber: o.orderNumber,
      orderDate: o.orderDate,
      publicToken: o.publicToken,
      tableNumber: o.tableNumber,
      customerName: o.customerName,
      customerNote: o.customerNote,
      status: o.status,
      subtotalAmount: Number.parseFloat(o.subtotalAmount),
      totalAmount: Number.parseFloat(o.totalAmount),
      lineNotifyStatus: o.lineNotifyStatus,
      lineNotifyError: o.lineNotifyError,
      lineNotifyAttempts: o.lineNotifyAttempts,
      lineNotifiedAt: o.lineNotifiedAt ? o.lineNotifiedAt.toISOString() : null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      items: itemsByOrder.get(o.id) ?? [],
    };
  });
}

export async function getOrderDetailById(
  orderId: string,
): Promise<OrderDTO | null> {
  if (!isValidUuid(orderId)) return null;
  const [row] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!row) return null;
  const [hydrated] = await hydrateOrders([row]);
  return hydrated ?? null;
}

export async function getPublicOrderById(
  slug: string,
  orderId: string,
  token: string,
): Promise<{ status: "ok"; order: OrderDTO } | { status: "not_found" } | { status: "forbidden" }> {
  if (!isValidUuid(orderId)) {
    return { status: "not_found" };
  }

  const [restaurant] = await db
    .select({ id: restaurants.id })
    .from(restaurants)
    .where(and(eq(restaurants.slug, slug), eq(restaurants.isActive, true)))
    .limit(1);

  if (!restaurant) return { status: "not_found" };

  const [row] = await db
    .select()
    .from(orders)
    .where(
      and(eq(orders.id, orderId), eq(orders.restaurantId, restaurant.id)),
    )
    .limit(1);

  if (!row) return { status: "not_found" };

  if (!token || !timingSafeTokenEqual(row.publicToken, token)) {
    return { status: "forbidden" };
  }

  const [hydrated] = await hydrateOrders([row]);
  return { status: "ok", order: hydrated };
}

export async function getPublicOrdersBatch(
  slug: string,
  pairs: Array<{ orderId: string; token: string }>,
): Promise<OrderDTO[]> {
  if (pairs.length === 0) return [];

  const [restaurant] = await db
    .select({ id: restaurants.id })
    .from(restaurants)
    .where(and(eq(restaurants.slug, slug), eq(restaurants.isActive, true)))
    .limit(1);

  if (!restaurant) return [];

  const ids = Array.from(
    new Set(pairs.map((p) => p.orderId).filter(isValidUuid)),
  );
  if (ids.length === 0) return [];

  const rows = await db
    .select()
    .from(orders)
    .where(
      and(eq(orders.restaurantId, restaurant.id), inArray(orders.id, ids)),
    )
    .orderBy(desc(orders.createdAt));

  const tokenById = new Map(pairs.map((p) => [p.orderId, p.token]));
  const authorizedRows = rows.filter((row) => {
    const token = tokenById.get(row.id);
    return Boolean(token && timingSafeTokenEqual(row.publicToken, token));
  });

  return hydrateOrders(authorizedRows);
}
