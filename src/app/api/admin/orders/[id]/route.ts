import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, orders } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { hydrateOrders, isValidUuid } from "@/lib/order-queries";
import { updateOrderStatusSchema } from "@/lib/validators/order";

export const dynamic = "force-dynamic";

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
  return NextResponse.json({ order: hydrated }, { status: 200 });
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
  return NextResponse.json({ order: hydrated }, { status: 200 });
}
