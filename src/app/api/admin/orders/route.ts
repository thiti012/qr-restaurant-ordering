import { and, desc, eq, gt, ilike, or, sql, type SQL } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, ORDER_STATUSES, orders, type OrderStatus } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ensureEnglishTranslationSchema } from "@/lib/ensure-schema";
import { hydrateOrders } from "@/lib/order-queries";
import { getBangkokDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  await ensureEnglishTranslationSchema();

  const restaurantId = auth.admin.restaurant.id;
  const searchParams = request.nextUrl.searchParams;
  const statusParam = searchParams.get("status");
  const searchParam = searchParams.get("search")?.trim();
  const dateParam = searchParams.get("date")?.trim();
  const sinceParam = searchParams.get("since")?.trim();
  const limitRaw = Number.parseInt(searchParams.get("limit") ?? "100", 10);
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(1, limitRaw), 200)
    : 100;

  const conditions: SQL[] = [eq(orders.restaurantId, restaurantId)];

  if (
    statusParam &&
    statusParam !== "all" &&
    (ORDER_STATUSES as readonly string[]).includes(statusParam)
  ) {
    conditions.push(eq(orders.status, statusParam as OrderStatus));
  }

  if (dateParam && dateParam !== "all") {
    const resolvedDate =
      dateParam === "today" ? getBangkokDateString() : dateParam;
    if (/^\d{4}-\d{2}-\d{2}$/.test(resolvedDate)) {
      conditions.push(eq(orders.orderDate, resolvedDate));
    }
  }

  if (sinceParam) {
    const sinceDate = new Date(sinceParam);
    if (!Number.isNaN(sinceDate.getTime())) {
      conditions.push(gt(orders.createdAt, sinceDate));
    }
  }

  if (searchParam) {
    const pattern = `%${searchParam}%`;
    const searchCond = or(
      ilike(orders.orderNumber, pattern),
      ilike(orders.tableNumber, pattern),
      ilike(orders.customerName, pattern),
      ilike(orders.customerNote, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  const todayDate = getBangkokDateString();
  const [rawRows, todaySummary] = await Promise.all([
    db
      .select()
      .from(orders)
      .where(and(...conditions))
      .orderBy(desc(orders.createdAt))
      .limit(limit),
    db
      .select({
        status: orders.status,
        count: sql<number>`count(*)::int`,
        revenue: sql<string>`COALESCE(SUM(${orders.totalAmount}), 0)::text`,
      })
      .from(orders)
      .where(
        and(eq(orders.restaurantId, restaurantId), eq(orders.orderDate, todayDate)),
      )
      .groupBy(orders.status),
  ]);

  const hydrated = await hydrateOrders(rawRows);

  let totalToday = 0;
  let pendingCount = 0;
  let preparingCount = 0;
  let readyCount = 0;
  let completedRevenueToday = 0;
  let activeRevenueToday = 0;

  for (const row of todaySummary) {
    totalToday += row.count;
    const rev = Number.parseFloat(row.revenue) || 0;
    if (row.status === "pending") pendingCount += row.count;
    if (row.status === "accepted" || row.status === "preparing")
      preparingCount += row.count;
    if (row.status === "ready") readyCount += row.count;
    if (row.status === "completed") completedRevenueToday += rev;
    if (row.status !== "cancelled") activeRevenueToday += rev;
  }

  return NextResponse.json(
    {
      orders: hydrated,
      stats: {
        todayDate,
        totalToday,
        pendingCount,
        preparingCount,
        readyCount,
        completedRevenueToday,
        activeRevenueToday,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
