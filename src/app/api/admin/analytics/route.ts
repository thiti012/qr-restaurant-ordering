import { sql, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, restaurantSettings } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ensureEnglishTranslationSchema } from "@/lib/ensure-schema";
import { getBangkokDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

type AnalyticsRange = "today" | "7d" | "30d" | "custom";

export interface AnalyticsSeriesPoint {
  key: string;
  label: string;
  revenue: number;
  orders: number;
}

export interface AnalyticsTopItem {
  key: string;
  menuItemId: string | null;
  name: string;
  categoryName: string;
  quantitySold: number;
  compedQuantity: number;
  revenue: number;
}

function isValidYyyyMmDd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;
  return date.toISOString().slice(0, 10) === value;
}

function shiftDateString(dateStr: string, deltaDays: number): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

function diffDaysInclusive(startStr: string, endStr: string): number {
  const startMs = Date.parse(`${startStr}T00:00:00Z`);
  const endMs = Date.parse(`${endStr}T00:00:00Z`);
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

function formatDayShortLabel(dateStr: string): string {
  const [, month, day] = dateStr.split("-");
  return `${day}/${month}`;
}

function calcPercentChange(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current === 0 ? 0 : null;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

type OrderSummaryRow = {
  completed_revenue: string;
  completed_orders: number;
  completed_discount: string;
  adjusted_orders: number;
  active_orders: number;
  active_revenue: string;
  cancelled_orders: number;
  prev_completed_revenue: string;
  prev_completed_orders: number;
};

type CompedSummaryRow = {
  comped_count: number;
  comped_value: string;
};

type ChartRow = {
  bucket: string | number;
  revenue: string;
  orders: number;
};

type TopItemRow = {
  item_key: string;
  menu_item_id: string | null;
  name: string;
  category_name: string | null;
  quantity_sold: number;
  comped_quantity: number;
  revenue: string;
};

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) return auth.response;

  const searchParams = request.nextUrl.searchParams;
  const rawRange = (searchParams.get("range") ?? "today").trim();
  const range: AnalyticsRange =
    rawRange === "7d" || rawRange === "30d" || rawRange === "custom"
      ? rawRange
      : "today";

  const today = getBangkokDateString();
  let startDate = today;
  let endDate = today;

  if (range === "7d") {
    startDate = shiftDateString(today, -6);
    endDate = today;
  } else if (range === "30d") {
    startDate = shiftDateString(today, -29);
    endDate = today;
  } else if (range === "custom") {
    const fromParam = searchParams.get("from")?.trim() ?? "";
    const toParam = searchParams.get("to")?.trim() ?? "";
    if (!isValidYyyyMmDd(fromParam) || !isValidYyyyMmDd(toParam)) {
      return NextResponse.json(
        { error: "รูปแบบวันที่เริ่มต้นหรือสิ้นสุดไม่ถูกต้อง (YYYY-MM-DD)" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    if (fromParam > toParam) {
      return NextResponse.json(
        { error: "วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    if (diffDaysInclusive(fromParam, toParam) > 366) {
      return NextResponse.json(
        { error: "เลือกช่วงเวลาย้อนหลังได้สูงสุด 366 วัน" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    startDate = fromParam;
    endDate = toParam;
  }

  const spanDays = diffDaysInclusive(startDate, endDate);
  const prevEndDate = shiftDateString(startDate, -1);
  const prevStartDate = shiftDateString(prevEndDate, -(spanDays - 1));
  const isSingleDay = startDate === endDate;

  try {
    await ensureEnglishTranslationSchema();

    const restaurantId = auth.admin.restaurant.id;

    const [
      settingsRows,
      summaryResult,
      compedResult,
      chartResult,
      topItemsResult,
    ] = await Promise.all([
      db
        .select({ currencySymbol: restaurantSettings.currencySymbol })
        .from(restaurantSettings)
        .where(eq(restaurantSettings.restaurantId, restaurantId))
        .limit(1),
      db.execute<OrderSummaryRow>(sql`
        SELECT
          COALESCE(SUM(total_amount) FILTER (
            WHERE order_date BETWEEN ${startDate}::date AND ${endDate}::date
              AND status = 'completed'
          ), 0)::text AS completed_revenue,
          COUNT(*) FILTER (
            WHERE order_date BETWEEN ${startDate}::date AND ${endDate}::date
              AND status = 'completed'
          )::int AS completed_orders,
          COALESCE(SUM(discount_amount) FILTER (
            WHERE order_date BETWEEN ${startDate}::date AND ${endDate}::date
              AND status = 'completed'
          ), 0)::text AS completed_discount,
          COUNT(*) FILTER (
            WHERE order_date BETWEEN ${startDate}::date AND ${endDate}::date
              AND status = 'completed'
              AND adjusted_at IS NOT NULL
          )::int AS adjusted_orders,
          COUNT(*) FILTER (
            WHERE order_date BETWEEN ${startDate}::date AND ${endDate}::date
              AND status IN ('pending', 'accepted', 'preparing', 'ready')
          )::int AS active_orders,
          COALESCE(SUM(total_amount) FILTER (
            WHERE order_date BETWEEN ${startDate}::date AND ${endDate}::date
              AND status IN ('pending', 'accepted', 'preparing', 'ready')
          ), 0)::text AS active_revenue,
          COUNT(*) FILTER (
            WHERE order_date BETWEEN ${startDate}::date AND ${endDate}::date
              AND status = 'cancelled'
          )::int AS cancelled_orders,
          COALESCE(SUM(total_amount) FILTER (
            WHERE order_date BETWEEN ${prevStartDate}::date AND ${prevEndDate}::date
              AND status = 'completed'
          ), 0)::text AS prev_completed_revenue,
          COUNT(*) FILTER (
            WHERE order_date BETWEEN ${prevStartDate}::date AND ${prevEndDate}::date
              AND status = 'completed'
          )::int AS prev_completed_orders
        FROM orders
        WHERE restaurant_id = ${restaurantId}::uuid
          AND order_date BETWEEN ${prevStartDate}::date AND ${endDate}::date
      `),
      db.execute<CompedSummaryRow>(sql`
        SELECT
          COALESCE(SUM(oi.quantity), 0)::int AS comped_count,
          COALESCE(SUM(oi.unit_price_snapshot * oi.quantity), 0)::text AS comped_value
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.restaurant_id = ${restaurantId}::uuid
          AND o.order_date BETWEEN ${startDate}::date AND ${endDate}::date
          AND o.status = 'completed'
          AND oi.is_comped = true
      `),
      isSingleDay
        ? db.execute<ChartRow>(sql`
            SELECT
              EXTRACT(HOUR FROM (created_at AT TIME ZONE 'Asia/Bangkok'))::int AS bucket,
              COALESCE(SUM(total_amount), 0)::text AS revenue,
              COUNT(*)::int AS orders
            FROM orders
            WHERE restaurant_id = ${restaurantId}::uuid
              AND order_date = ${startDate}::date
              AND status = 'completed'
            GROUP BY bucket
            ORDER BY bucket ASC
          `)
        : db.execute<ChartRow>(sql`
            SELECT
              order_date::text AS bucket,
              COALESCE(SUM(total_amount), 0)::text AS revenue,
              COUNT(*)::int AS orders
            FROM orders
            WHERE restaurant_id = ${restaurantId}::uuid
              AND order_date BETWEEN ${startDate}::date AND ${endDate}::date
              AND status = 'completed'
            GROUP BY order_date
            ORDER BY order_date ASC
          `),
      db.execute<TopItemRow>(sql`
        SELECT
          COALESCE(oi.menu_item_id::text, 'custom:' || oi.item_name_snapshot) AS item_key,
          MAX(oi.menu_item_id::text) AS menu_item_id,
          MAX(COALESCE(mi.name, oi.item_name_snapshot)) AS name,
          MAX(c.name) AS category_name,
          COALESCE(SUM(oi.quantity), 0)::int AS quantity_sold,
          COALESCE(SUM(CASE WHEN oi.is_comped THEN oi.quantity ELSE 0 END), 0)::int AS comped_quantity,
          COALESCE(SUM(oi.line_total), 0)::text AS revenue
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
        LEFT JOIN categories c ON c.id = mi.category_id
        WHERE o.restaurant_id = ${restaurantId}::uuid
          AND o.order_date BETWEEN ${startDate}::date AND ${endDate}::date
          AND o.status = 'completed'
        GROUP BY COALESCE(oi.menu_item_id::text, 'custom:' || oi.item_name_snapshot)
      `),
    ]);

    const currencySymbol = settingsRows[0]?.currencySymbol ?? "฿";
    const sRow = summaryResult.rows[0];
    const cRow = compedResult.rows[0];

    const completedRevenue =
      Number.parseFloat(sRow?.completed_revenue ?? "0") || 0;
    const completedOrders = sRow?.completed_orders ?? 0;
    const completedDiscount =
      Number.parseFloat(sRow?.completed_discount ?? "0") || 0;
    const adjustedOrders = sRow?.adjusted_orders ?? 0;
    const activeOrders = sRow?.active_orders ?? 0;
    const activeRevenue = Number.parseFloat(sRow?.active_revenue ?? "0") || 0;
    const cancelledOrders = sRow?.cancelled_orders ?? 0;
    const prevCompletedRevenue =
      Number.parseFloat(sRow?.prev_completed_revenue ?? "0") || 0;
    const prevCompletedOrders = sRow?.prev_completed_orders ?? 0;

    const averageOrderValue =
      completedOrders > 0
        ? Math.round((completedRevenue / completedOrders) * 100) / 100
        : 0;

    const compedCount = cRow?.comped_count ?? 0;
    const compedValue = Number.parseFloat(cRow?.comped_value ?? "0") || 0;

    const series: AnalyticsSeriesPoint[] = [];
    if (isSingleDay) {
      const hourMap = new Map<number, { revenue: number; orders: number }>();
      for (const row of chartResult.rows) {
        const hour = Number(row.bucket);
        hourMap.set(hour, {
          revenue: Number.parseFloat(row.revenue) || 0,
          orders: row.orders ?? 0,
        });
      }
      for (let h = 0; h < 24; h++) {
        const hit = hourMap.get(h);
        const label = `${String(h).padStart(2, "0")}:00`;
        series.push({
          key: String(h),
          label,
          revenue: hit?.revenue ?? 0,
          orders: hit?.orders ?? 0,
        });
      }
    } else {
      const dayMap = new Map<string, { revenue: number; orders: number }>();
      for (const row of chartResult.rows) {
        const key = String(row.bucket);
        dayMap.set(key, {
          revenue: Number.parseFloat(row.revenue) || 0,
          orders: row.orders ?? 0,
        });
      }
      for (let i = 0; i < spanDays; i++) {
        const dateKey = shiftDateString(startDate, i);
        const hit = dayMap.get(dateKey);
        series.push({
          key: dateKey,
          label: formatDayShortLabel(dateKey),
          revenue: hit?.revenue ?? 0,
          orders: hit?.orders ?? 0,
        });
      }
    }

    const mappedItems: AnalyticsTopItem[] = topItemsResult.rows.map((row) => ({
      key: row.item_key,
      menuItemId: row.menu_item_id,
      name: row.name,
      categoryName:
        row.category_name ??
        (row.menu_item_id ? "อื่นๆ" : "รายการพิเศษ / เพิ่มเอง"),
      quantitySold: row.quantity_sold ?? 0,
      compedQuantity: row.comped_quantity ?? 0,
      revenue: Number.parseFloat(row.revenue) || 0,
    }));

    const topByQuantity = [...mappedItems]
      .sort(
        (a, b) =>
          b.quantitySold - a.quantitySold ||
          b.revenue - a.revenue ||
          a.name.localeCompare(b.name),
      )
      .slice(0, 10);

    const topByRevenue = [...mappedItems]
      .sort(
        (a, b) =>
          b.revenue - a.revenue ||
          b.quantitySold - a.quantitySold ||
          a.name.localeCompare(b.name),
      )
      .slice(0, 10);

    return NextResponse.json(
      {
        range,
        startDate,
        endDate,
        currencySymbol,
        summary: {
          completedRevenue,
          completedOrders,
          averageOrderValue,
          completedDiscount,
          adjustedOrders,
          compedCount,
          compedValue,
          activeOrders,
          activeRevenue,
          cancelledOrders,
          prevCompletedRevenue,
          prevCompletedOrders,
          revenueChangePct: calcPercentChange(
            completedRevenue,
            prevCompletedRevenue,
          ),
          ordersChangePct: calcPercentChange(
            completedOrders,
            prevCompletedOrders,
          ),
        },
        granularity: isSingleDay ? "hour" : "day",
        series,
        topByQuantity,
        topByRevenue,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("GET /api/admin/analytics error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลสรุปยอดขายได้ กรุณาลองใหม่อีกครั้ง" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
