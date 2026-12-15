import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../../db";
import {
  orders,
  type LineNotifyStatus,
  type OptionType,
  type OrderStatus,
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

export interface PreloadedRestaurantMeta {
  id: string;
  name: string;
  nameEn?: string | null;
  phone?: string | null;
  address?: string | null;
  addressEn?: string | null;
  slug: string;
  currencySymbol?: string;
}

export interface HydrateOrdersOptions {
  restaurant?: PreloadedRestaurantMeta;
}

type RawOrderItemOptionJson = {
  id: string;
  optionId: string | null;
  optionValueId: string | null;
  optionNameSnapshot: string;
  optionNameEnSnapshot?: string | null;
  optionTypeSnapshot: OptionType;
  valueNameSnapshot: string;
  valueNameEnSnapshot?: string | null;
  priceDeltaSnapshot: number | string;
};

type RawOrderItemJson = {
  id: string;
  menuItemId: string | null;
  itemNameSnapshot: string;
  itemNameEnSnapshot?: string | null;
  basePriceSnapshot: number | string;
  optionsTotalSnapshot: number | string;
  unitPriceSnapshot: number | string;
  quantity: number;
  lineTotal: number | string;
  isComped?: boolean | null;
  compReason?: string | null;
  specialInstructions: string | null;
  options: RawOrderItemOptionJson[] | null;
};

type RawRestaurantMetaJson = {
  id: string;
  name: string;
  nameEn?: string | null;
  phone?: string | null;
  address?: string | null;
  addressEn?: string | null;
  slug: string;
  currencySymbol: string;
};

type OrderCteRow = {
  id: string;
  restaurant_id: string;
  order_number: string;
  order_date: string;
  public_token: string;
  table_number: string | null;
  customer_name: string | null;
  customer_note: string | null;
  status: OrderStatus;
  subtotal_amount: number | string;
  discount_amount: number | string | null;
  total_amount: number | string;
  adjustment_note: string | null;
  adjusted_by_name: string | null;
  adjusted_at: Date | string | null;
  line_notify_status: LineNotifyStatus;
  line_notify_error: string | null;
  line_notify_attempts: number;
  line_notified_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
  restaurant_name: string | null;
  restaurant_name_en: string | null;
  restaurant_phone: string | null;
  restaurant_address: string | null;
  restaurant_address_en: string | null;
  restaurant_slug: string | null;
  currency_symbol: string | null;
  items: RawOrderItemJson[] | string | null;
};

type HydrateItemsOnlyCteRow = {
  items_by_order: Record<string, RawOrderItemJson[]> | string | null;
};

type HydrateFullCteRow = {
  items_by_order: Record<string, RawOrderItemJson[]> | string | null;
  restaurants: RawRestaurantMetaJson[] | string | null;
};

function parseJsonValue<T>(value: T | string | null | undefined, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  return typeof value === "string" ? (JSON.parse(value) as T) : value;
}

function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toNumber(value: number | string): number {
  return typeof value === "number" ? value : Number.parseFloat(value);
}

function mapRawItems(
  rawItems: RawOrderItemJson[] | string | null | undefined,
): OrderItemDTO[] {
  const parsed = parseJsonValue<RawOrderItemJson[]>(rawItems, []);
  return parsed.map((item) => ({
    id: item.id,
    menuItemId: item.menuItemId,
    itemNameSnapshot: item.itemNameSnapshot,
    itemNameEnSnapshot: item.itemNameEnSnapshot ?? null,
    basePriceSnapshot: toNumber(item.basePriceSnapshot),
    optionsTotalSnapshot: toNumber(item.optionsTotalSnapshot),
    unitPriceSnapshot: toNumber(item.unitPriceSnapshot),
    quantity: item.quantity,
    lineTotal: toNumber(item.lineTotal),
    isComped: Boolean(item.isComped),
    compReason: item.compReason ?? null,
    specialInstructions: item.specialInstructions,
    options: (item.options ?? []).map(
      (opt): OrderItemOptionDTO => ({
        id: opt.id,
        optionId: opt.optionId,
        optionValueId: opt.optionValueId,
        optionNameSnapshot: opt.optionNameSnapshot,
        optionNameEnSnapshot: opt.optionNameEnSnapshot ?? null,
        optionTypeSnapshot: opt.optionTypeSnapshot,
        valueNameSnapshot: opt.valueNameSnapshot,
        valueNameEnSnapshot: opt.valueNameEnSnapshot ?? null,
        priceDeltaSnapshot: toNumber(opt.priceDeltaSnapshot),
      }),
    ),
  }));
}

function mapCteRowToOrderDTO(row: OrderCteRow): OrderDTO {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    restaurantName: row.restaurant_name ?? undefined,
    restaurantNameEn: row.restaurant_name_en ?? null,
    restaurantPhone: row.restaurant_phone ?? null,
    restaurantAddress: row.restaurant_address ?? null,
    restaurantAddressEn: row.restaurant_address_en ?? null,
    restaurantSlug: row.restaurant_slug ?? undefined,
    currencySymbol: row.currency_symbol ?? "฿",
    orderNumber: row.order_number,
    orderDate: row.order_date,
    publicToken: row.public_token,
    tableNumber: row.table_number,
    customerName: row.customer_name,
    customerNote: row.customer_note,
    status: row.status,
    subtotalAmount: toNumber(row.subtotal_amount),
    discountAmount:
      row.discount_amount !== null && row.discount_amount !== undefined
        ? toNumber(row.discount_amount) || 0
        : 0,
    totalAmount: toNumber(row.total_amount),
    adjustmentNote: row.adjustment_note ?? null,
    adjustedByName: row.adjusted_by_name ?? null,
    adjustedAt: row.adjusted_at ? toIsoTimestamp(row.adjusted_at) : null,
    lineNotifyStatus: row.line_notify_status,
    lineNotifyError: row.line_notify_error,
    lineNotifyAttempts: row.line_notify_attempts,
    lineNotifiedAt: row.line_notified_at
      ? toIsoTimestamp(row.line_notified_at)
      : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
    items: mapRawItems(row.items),
  };
}

export async function hydrateOrders(
  rawOrders: Array<typeof orders.$inferSelect>,
  options?: HydrateOrdersOptions,
): Promise<OrderDTO[]> {
  if (rawOrders.length === 0) return [];

  const orderIds = rawOrders.map((o) => o.id);
  const orderIdList = sql.join(
    orderIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );

  const preloadedRest = options?.restaurant;
  const hasCompletePreloadedRest = Boolean(
    preloadedRest &&
      preloadedRest.currencySymbol !== undefined &&
      rawOrders.every((o) => o.restaurantId === preloadedRest.id),
  );

  let itemsByOrderMap: Record<string, RawOrderItemJson[]> = {};
  const restMap = new Map<string, RawRestaurantMetaJson>();

  if (hasCompletePreloadedRest && preloadedRest) {
    restMap.set(preloadedRest.id, {
      id: preloadedRest.id,
      name: preloadedRest.name,
      nameEn: preloadedRest.nameEn ?? null,
      phone: preloadedRest.phone ?? null,
      address: preloadedRest.address ?? null,
      addressEn: preloadedRest.addressEn ?? null,
      slug: preloadedRest.slug,
      currencySymbol: preloadedRest.currencySymbol ?? "฿",
    });

    const result = await db.execute<HydrateItemsOnlyCteRow>(sql`
      WITH item_opts AS (
        SELECT
          oio.order_item_id,
          jsonb_agg(
            jsonb_build_object(
              'id', oio.id,
              'optionId', oio.option_id,
              'optionValueId', oio.option_value_id,
              'optionNameSnapshot', oio.option_name_snapshot,
              'optionNameEnSnapshot', to_jsonb(oio)->>'option_name_en_snapshot',
              'optionTypeSnapshot', oio.option_type_snapshot,
              'valueNameSnapshot', oio.value_name_snapshot,
              'valueNameEnSnapshot', to_jsonb(oio)->>'value_name_en_snapshot',
              'priceDeltaSnapshot', oio.price_delta_snapshot::text
            )
            ORDER BY oio.created_at ASC, oio.id ASC
          ) AS options
        FROM order_item_options oio
        INNER JOIN order_items oi ON oi.id = oio.order_item_id
        WHERE oi.order_id IN (${orderIdList})
        GROUP BY oio.order_item_id
      ),
      items_by_order AS (
        SELECT
          oi.order_id,
          jsonb_agg(
            jsonb_build_object(
              'id', oi.id,
              'menuItemId', oi.menu_item_id,
              'itemNameSnapshot', oi.item_name_snapshot,
              'itemNameEnSnapshot', to_jsonb(oi)->>'item_name_en_snapshot',
              'basePriceSnapshot', oi.base_price_snapshot::text,
              'optionsTotalSnapshot', oi.options_total_snapshot::text,
              'unitPriceSnapshot', oi.unit_price_snapshot::text,
              'quantity', oi.quantity,
              'lineTotal', oi.line_total::text,
              'isComped', COALESCE((to_jsonb(oi)->>'is_comped')::boolean, false),
              'compReason', to_jsonb(oi)->>'comp_reason',
              'specialInstructions', oi.special_instructions,
              'options', COALESCE(io.options, '[]'::jsonb)
            )
            ORDER BY oi.created_at ASC, oi.id ASC
          ) AS items
        FROM order_items oi
        LEFT JOIN item_opts io ON io.order_item_id = oi.id
        WHERE oi.order_id IN (${orderIdList})
        GROUP BY oi.order_id
      )
      SELECT
        COALESCE(
          (
            SELECT jsonb_object_agg(ibo.order_id::text, ibo.items)
            FROM items_by_order ibo
          ),
          '{}'::jsonb
        ) AS items_by_order
    `);

    itemsByOrderMap = parseJsonValue<Record<string, RawOrderItemJson[]>>(
      result.rows[0]?.items_by_order,
      {},
    );
  } else {
    const restaurantIds = Array.from(
      new Set(rawOrders.map((o) => o.restaurantId)),
    );
    const restaurantIdList = sql.join(
      restaurantIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    );

    const result = await db.execute<HydrateFullCteRow>(sql`
      WITH item_opts AS (
        SELECT
          oio.order_item_id,
          jsonb_agg(
            jsonb_build_object(
              'id', oio.id,
              'optionId', oio.option_id,
              'optionValueId', oio.option_value_id,
              'optionNameSnapshot', oio.option_name_snapshot,
              'optionNameEnSnapshot', to_jsonb(oio)->>'option_name_en_snapshot',
              'optionTypeSnapshot', oio.option_type_snapshot,
              'valueNameSnapshot', oio.value_name_snapshot,
              'valueNameEnSnapshot', to_jsonb(oio)->>'value_name_en_snapshot',
              'priceDeltaSnapshot', oio.price_delta_snapshot::text
            )
            ORDER BY oio.created_at ASC, oio.id ASC
          ) AS options
        FROM order_item_options oio
        INNER JOIN order_items oi ON oi.id = oio.order_item_id
        WHERE oi.order_id IN (${orderIdList})
        GROUP BY oio.order_item_id
      ),
      items_by_order AS (
        SELECT
          oi.order_id,
          jsonb_agg(
            jsonb_build_object(
              'id', oi.id,
              'menuItemId', oi.menu_item_id,
              'itemNameSnapshot', oi.item_name_snapshot,
              'itemNameEnSnapshot', to_jsonb(oi)->>'item_name_en_snapshot',
              'basePriceSnapshot', oi.base_price_snapshot::text,
              'optionsTotalSnapshot', oi.options_total_snapshot::text,
              'unitPriceSnapshot', oi.unit_price_snapshot::text,
              'quantity', oi.quantity,
              'lineTotal', oi.line_total::text,
              'isComped', COALESCE((to_jsonb(oi)->>'is_comped')::boolean, false),
              'compReason', to_jsonb(oi)->>'comp_reason',
              'specialInstructions', oi.special_instructions,
              'options', COALESCE(io.options, '[]'::jsonb)
            )
            ORDER BY oi.created_at ASC, oi.id ASC
          ) AS items
        FROM order_items oi
        LEFT JOIN item_opts io ON io.order_item_id = oi.id
        WHERE oi.order_id IN (${orderIdList})
        GROUP BY oi.order_id
      ),
      rests AS (
        SELECT
          r.id,
          r.name,
          to_jsonb(r)->>'name_en' AS name_en,
          r.phone,
          r.address,
          to_jsonb(r)->>'address_en' AS address_en,
          r.slug,
          COALESCE(rs.currency_symbol, '฿') AS currency_symbol
        FROM restaurants r
        LEFT JOIN restaurant_settings rs
          ON rs.restaurant_id = r.id
        WHERE r.id IN (${restaurantIdList})
      )
      SELECT
        COALESCE(
          (
            SELECT jsonb_object_agg(ibo.order_id::text, ibo.items)
            FROM items_by_order ibo
          ),
          '{}'::jsonb
        ) AS items_by_order,
        COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', r.id,
                'name', r.name,
                'nameEn', r.name_en,
                'phone', r.phone,
                'address', r.address,
                'addressEn', r.address_en,
                'slug', r.slug,
                'currencySymbol', r.currency_symbol
              )
            )
            FROM rests r
          ),
          '[]'::jsonb
        ) AS restaurants
    `);

    const row = result.rows[0];
    itemsByOrderMap = parseJsonValue<Record<string, RawOrderItemJson[]>>(
      row?.items_by_order,
      {},
    );
    const restRows = parseJsonValue<RawRestaurantMetaJson[]>(
      row?.restaurants,
      [],
    );
    for (const rest of restRows) {
      restMap.set(rest.id, rest);
    }
  }

  return rawOrders.map((o) => {
    const rest = restMap.get(o.restaurantId);
    return {
      id: o.id,
      restaurantId: o.restaurantId,
      restaurantName: rest?.name,
      restaurantNameEn: rest?.nameEn ?? null,
      restaurantPhone: rest?.phone ?? null,
      restaurantAddress: rest?.address ?? null,
      restaurantAddressEn: rest?.addressEn ?? null,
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
      discountAmount: Number.parseFloat(o.discountAmount ?? "0") || 0,
      totalAmount: Number.parseFloat(o.totalAmount),
      adjustmentNote: o.adjustmentNote ?? null,
      adjustedByName: o.adjustedByName ?? null,
      adjustedAt: o.adjustedAt ? o.adjustedAt.toISOString() : null,
      lineNotifyStatus: o.lineNotifyStatus,
      lineNotifyError: o.lineNotifyError,
      lineNotifyAttempts: o.lineNotifyAttempts,
      lineNotifiedAt: o.lineNotifiedAt ? o.lineNotifiedAt.toISOString() : null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      items: mapRawItems(itemsByOrderMap[o.id]),
    };
  });
}

export async function getOrderDetailById(
  orderId: string,
): Promise<OrderDTO | null> {
  if (!isValidUuid(orderId)) return null;

  const result = await db.execute<OrderCteRow>(sql`
    WITH target_order AS (
      SELECT
        o.id,
        o.restaurant_id,
        o.order_number,
        o.order_date::text AS order_date,
        o.public_token,
        o.table_number,
        o.customer_name,
        o.customer_note,
        o.status,
        o.subtotal_amount::text AS subtotal_amount,
        COALESCE(to_jsonb(o)->>'discount_amount', '0') AS discount_amount,
        o.total_amount::text AS total_amount,
        to_jsonb(o)->>'adjustment_note' AS adjustment_note,
        to_jsonb(o)->>'adjusted_by_name' AS adjusted_by_name,
        to_jsonb(o)->>'adjusted_at' AS adjusted_at,
        o.line_notify_status,
        o.line_notify_error,
        o.line_notify_attempts,
        o.line_notified_at,
        o.created_at,
        o.updated_at,
        r.name AS restaurant_name,
        to_jsonb(r)->>'name_en' AS restaurant_name_en,
        r.phone AS restaurant_phone,
        r.address AS restaurant_address,
        to_jsonb(r)->>'address_en' AS restaurant_address_en,
        r.slug AS restaurant_slug,
        COALESCE(rs.currency_symbol, '฿') AS currency_symbol
      FROM orders o
      LEFT JOIN restaurants r
        ON r.id = o.restaurant_id
      LEFT JOIN restaurant_settings rs
        ON rs.restaurant_id = r.id
      WHERE o.id = ${orderId}::uuid
      LIMIT 1
    ),
    item_opts AS (
      SELECT
        oio.order_item_id,
        jsonb_agg(
          jsonb_build_object(
            'id', oio.id,
            'optionId', oio.option_id,
            'optionValueId', oio.option_value_id,
            'optionNameSnapshot', oio.option_name_snapshot,
            'optionNameEnSnapshot', to_jsonb(oio)->>'option_name_en_snapshot',
            'optionTypeSnapshot', oio.option_type_snapshot,
            'valueNameSnapshot', oio.value_name_snapshot,
            'valueNameEnSnapshot', to_jsonb(oio)->>'value_name_en_snapshot',
            'priceDeltaSnapshot', oio.price_delta_snapshot::text
          )
          ORDER BY oio.created_at ASC, oio.id ASC
        ) AS options
      FROM order_item_options oio
      INNER JOIN order_items oi ON oi.id = oio.order_item_id
      INNER JOIN target_order t ON t.id = oi.order_id
      GROUP BY oio.order_item_id
    ),
    order_items_agg AS (
      SELECT
        oi.order_id,
        jsonb_agg(
          jsonb_build_object(
            'id', oi.id,
            'menuItemId', oi.menu_item_id,
            'itemNameSnapshot', oi.item_name_snapshot,
            'itemNameEnSnapshot', to_jsonb(oi)->>'item_name_en_snapshot',
            'basePriceSnapshot', oi.base_price_snapshot::text,
            'optionsTotalSnapshot', oi.options_total_snapshot::text,
            'unitPriceSnapshot', oi.unit_price_snapshot::text,
            'quantity', oi.quantity,
            'lineTotal', oi.line_total::text,
            'isComped', COALESCE((to_jsonb(oi)->>'is_comped')::boolean, false),
            'compReason', to_jsonb(oi)->>'comp_reason',
            'specialInstructions', oi.special_instructions,
            'options', COALESCE(io.options, '[]'::jsonb)
          )
          ORDER BY oi.created_at ASC, oi.id ASC
        ) AS items
      FROM order_items oi
      INNER JOIN target_order t ON t.id = oi.order_id
      LEFT JOIN item_opts io ON io.order_item_id = oi.id
      GROUP BY oi.order_id
    )
    SELECT
      t.*,
      COALESCE(oia.items, '[]'::jsonb) AS items
    FROM target_order t
    LEFT JOIN order_items_agg oia ON oia.order_id = t.id
  `);

  const row = result.rows[0];
  return row ? mapCteRowToOrderDTO(row) : null;
}

export async function getPublicOrderById(
  slug: string,
  orderId: string,
  token: string,
): Promise<
  | { status: "ok"; order: OrderDTO }
  | { status: "not_found" }
  | { status: "forbidden" }
> {
  if (!isValidUuid(orderId)) {
    return { status: "not_found" };
  }

  const result = await db.execute<OrderCteRow>(sql`
    WITH target_order AS (
      SELECT
        o.id,
        o.restaurant_id,
        o.order_number,
        o.order_date::text AS order_date,
        o.public_token,
        o.table_number,
        o.customer_name,
        o.customer_note,
        o.status,
        o.subtotal_amount::text AS subtotal_amount,
        COALESCE(to_jsonb(o)->>'discount_amount', '0') AS discount_amount,
        o.total_amount::text AS total_amount,
        to_jsonb(o)->>'adjustment_note' AS adjustment_note,
        to_jsonb(o)->>'adjusted_by_name' AS adjusted_by_name,
        to_jsonb(o)->>'adjusted_at' AS adjusted_at,
        o.line_notify_status,
        o.line_notify_error,
        o.line_notify_attempts,
        o.line_notified_at,
        o.created_at,
        o.updated_at,
        r.name AS restaurant_name,
        to_jsonb(r)->>'name_en' AS restaurant_name_en,
        r.phone AS restaurant_phone,
        r.address AS restaurant_address,
        to_jsonb(r)->>'address_en' AS restaurant_address_en,
        r.slug AS restaurant_slug,
        COALESCE(rs.currency_symbol, '฿') AS currency_symbol
      FROM orders o
      INNER JOIN restaurants r
        ON r.id = o.restaurant_id
        AND r.slug = ${slug}
        AND r.is_active = true
      LEFT JOIN restaurant_settings rs
        ON rs.restaurant_id = r.id
      WHERE o.id = ${orderId}::uuid
      LIMIT 1
    ),
    item_opts AS (
      SELECT
        oio.order_item_id,
        jsonb_agg(
          jsonb_build_object(
            'id', oio.id,
            'optionId', oio.option_id,
            'optionValueId', oio.option_value_id,
            'optionNameSnapshot', oio.option_name_snapshot,
            'optionNameEnSnapshot', to_jsonb(oio)->>'option_name_en_snapshot',
            'optionTypeSnapshot', oio.option_type_snapshot,
            'valueNameSnapshot', oio.value_name_snapshot,
            'valueNameEnSnapshot', to_jsonb(oio)->>'value_name_en_snapshot',
            'priceDeltaSnapshot', oio.price_delta_snapshot::text
          )
          ORDER BY oio.created_at ASC, oio.id ASC
        ) AS options
      FROM order_item_options oio
      INNER JOIN order_items oi ON oi.id = oio.order_item_id
      INNER JOIN target_order t ON t.id = oi.order_id
      GROUP BY oio.order_item_id
    ),
    order_items_agg AS (
      SELECT
        oi.order_id,
        jsonb_agg(
          jsonb_build_object(
            'id', oi.id,
            'menuItemId', oi.menu_item_id,
            'itemNameSnapshot', oi.item_name_snapshot,
            'itemNameEnSnapshot', to_jsonb(oi)->>'item_name_en_snapshot',
            'basePriceSnapshot', oi.base_price_snapshot::text,
            'optionsTotalSnapshot', oi.options_total_snapshot::text,
            'unitPriceSnapshot', oi.unit_price_snapshot::text,
            'quantity', oi.quantity,
            'lineTotal', oi.line_total::text,
            'isComped', COALESCE((to_jsonb(oi)->>'is_comped')::boolean, false),
            'compReason', to_jsonb(oi)->>'comp_reason',
            'specialInstructions', oi.special_instructions,
            'options', COALESCE(io.options, '[]'::jsonb)
          )
          ORDER BY oi.created_at ASC, oi.id ASC
        ) AS items
      FROM order_items oi
      INNER JOIN target_order t ON t.id = oi.order_id
      LEFT JOIN item_opts io ON io.order_item_id = oi.id
      GROUP BY oi.order_id
    )
    SELECT
      t.*,
      COALESCE(oia.items, '[]'::jsonb) AS items
    FROM target_order t
    LEFT JOIN order_items_agg oia ON oia.order_id = t.id
  `);

  const row = result.rows[0];
  if (!row) return { status: "not_found" };

  if (!token || !timingSafeTokenEqual(row.public_token, token)) {
    return { status: "forbidden" };
  }

  return { status: "ok", order: mapCteRowToOrderDTO(row) };
}

export async function getPublicOrdersBatch(
  slug: string,
  pairs: Array<{ orderId: string; token: string }>,
): Promise<OrderDTO[]> {
  if (pairs.length === 0) return [];

  const validIds = Array.from(
    new Set(pairs.map((p) => p.orderId).filter(isValidUuid)),
  );
  if (validIds.length === 0) return [];

  const tokenById = new Map(pairs.map((p) => [p.orderId, p.token]));
  const idList = sql.join(
    validIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );

  const result = await db.execute<OrderCteRow>(sql`
    WITH target_orders AS (
      SELECT
        o.id,
        o.restaurant_id,
        o.order_number,
        o.order_date::text AS order_date,
        o.public_token,
        o.table_number,
        o.customer_name,
        o.customer_note,
        o.status,
        o.subtotal_amount::text AS subtotal_amount,
        COALESCE(to_jsonb(o)->>'discount_amount', '0') AS discount_amount,
        o.total_amount::text AS total_amount,
        to_jsonb(o)->>'adjustment_note' AS adjustment_note,
        to_jsonb(o)->>'adjusted_by_name' AS adjusted_by_name,
        to_jsonb(o)->>'adjusted_at' AS adjusted_at,
        o.line_notify_status,
        o.line_notify_error,
        o.line_notify_attempts,
        o.line_notified_at,
        o.created_at,
        o.updated_at,
        r.name AS restaurant_name,
        to_jsonb(r)->>'name_en' AS restaurant_name_en,
        r.phone AS restaurant_phone,
        r.address AS restaurant_address,
        to_jsonb(r)->>'address_en' AS restaurant_address_en,
        r.slug AS restaurant_slug,
        COALESCE(rs.currency_symbol, '฿') AS currency_symbol
      FROM orders o
      INNER JOIN restaurants r
        ON r.id = o.restaurant_id
        AND r.slug = ${slug}
        AND r.is_active = true
      LEFT JOIN restaurant_settings rs
        ON rs.restaurant_id = r.id
      WHERE o.id IN (${idList})
    ),
    item_opts AS (
      SELECT
        oio.order_item_id,
        jsonb_agg(
          jsonb_build_object(
            'id', oio.id,
            'optionId', oio.option_id,
            'optionValueId', oio.option_value_id,
            'optionNameSnapshot', oio.option_name_snapshot,
            'optionNameEnSnapshot', to_jsonb(oio)->>'option_name_en_snapshot',
            'optionTypeSnapshot', oio.option_type_snapshot,
            'valueNameSnapshot', oio.value_name_snapshot,
            'valueNameEnSnapshot', to_jsonb(oio)->>'value_name_en_snapshot',
            'priceDeltaSnapshot', oio.price_delta_snapshot::text
          )
          ORDER BY oio.created_at ASC, oio.id ASC
        ) AS options
      FROM order_item_options oio
      INNER JOIN order_items oi ON oi.id = oio.order_item_id
      INNER JOIN target_orders t ON t.id = oi.order_id
      GROUP BY oio.order_item_id
    ),
    order_items_agg AS (
      SELECT
        oi.order_id,
        jsonb_agg(
          jsonb_build_object(
            'id', oi.id,
            'menuItemId', oi.menu_item_id,
            'itemNameSnapshot', oi.item_name_snapshot,
            'itemNameEnSnapshot', to_jsonb(oi)->>'item_name_en_snapshot',
            'basePriceSnapshot', oi.base_price_snapshot::text,
            'optionsTotalSnapshot', oi.options_total_snapshot::text,
            'unitPriceSnapshot', oi.unit_price_snapshot::text,
            'quantity', oi.quantity,
            'lineTotal', oi.line_total::text,
            'isComped', COALESCE((to_jsonb(oi)->>'is_comped')::boolean, false),
            'compReason', to_jsonb(oi)->>'comp_reason',
            'specialInstructions', oi.special_instructions,
            'options', COALESCE(io.options, '[]'::jsonb)
          )
          ORDER BY oi.created_at ASC, oi.id ASC
        ) AS items
      FROM order_items oi
      INNER JOIN target_orders t ON t.id = oi.order_id
      LEFT JOIN item_opts io ON io.order_item_id = oi.id
      GROUP BY oi.order_id
    )
    SELECT
      t.*,
      COALESCE(oia.items, '[]'::jsonb) AS items
    FROM target_orders t
    LEFT JOIN order_items_agg oia ON oia.order_id = t.id
    ORDER BY t.created_at DESC, t.id DESC
  `);

  return result.rows
    .filter((row) => {
      const token = tokenById.get(row.id);
      return Boolean(token && timingSafeTokenEqual(row.public_token, token));
    })
    .map(mapCteRowToOrderDTO);
}
