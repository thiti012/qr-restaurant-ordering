import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, orders } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { sendOrderLineNotification } from "@/lib/line";
import { hydrateOrders, isValidUuid } from "@/lib/order-queries";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "รหัสออเดอร์ไม่ถูกต้อง" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.id, id),
        eq(orders.restaurantId, auth.admin.restaurant.id),
      ),
    )
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "ไม่พบข้อมูลออเดอร์" }, { status: 404 });
  }

  const result = await sendOrderLineNotification(existing.id);

  const [updated] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, existing.id))
    .limit(1);
  const [hydrated] = await hydrateOrders([updated]);

  return NextResponse.json(
    {
      result,
      order: hydrated,
    },
    { status: 200 },
  );
}
