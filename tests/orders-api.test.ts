import crypto from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "../db";
import {
  categories,
  menuItems,
  menuOptions,
  menuOptionValues,
  orders,
  restaurants,
} from "../db/schema";
import { getPublicMenuBySlug } from "../src/lib/menu-queries";
import { POST as postOrder } from "../src/app/api/public/[slug]/orders/route";
import { GET as getOrder } from "../src/app/api/public/[slug]/orders/[orderId]/route";
import { resetRateLimit } from "../src/lib/rate-limit";

describe("Phase 4: Order submission, snapshots, idempotency, and token guard", () => {
  const createdOrderIds: string[] = [];
  let tempItemId: string | null = null;

  afterAll(async () => {
    for (const id of createdOrderIds) {
      await db.delete(orders).where(eq(orders.id, id));
    }
    if (tempItemId) {
      await db.delete(menuItems).where(eq(menuItems.id, tempItemId));
    }
    resetRateLimit();
    await pool.end();
  });

  it("creates order with server-side prices, idempotency, public token guard, and immutable snapshots", async () => {
    const slug = "khnomjeen-banrao";
    const menu = await getPublicMenuBySlug(slug);
    expect(menu).not.toBeNull();

    const [restaurant] = await db
      .select()
      .from(restaurants)
      .where(eq(restaurants.slug, slug));
    const [cat] = await db
      .select()
      .from(categories)
      .where(eq(categories.restaurantId, restaurant.id));

    // Create a temporary menu item with protein (+25) and spice (+0) so seeded items stay untouched
    const [tempItem] = await db
      .insert(menuItems)
      .values({
        restaurantId: restaurant.id,
        categoryId: cat.id,
        name: "เมนูทดสอบประวัติ",
        description: "ทดสอบ snapshot",
        basePrice: "60.00",
        isAvailable: true,
        sortOrder: 99,
      })
      .returning();
    tempItemId = tempItem.id;

    const [optProtein] = await db
      .insert(menuOptions)
      .values({
        restaurantId: restaurant.id,
        menuItemId: tempItem.id,
        name: "เนื้อสัตว์",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
      })
      .returning();

    const [valBeef] = await db
      .insert(menuOptionValues)
      .values({
        optionId: optProtein.id,
        name: "เนื้อน่องลาย",
        priceDelta: "25.00",
        isDefault: true,
        sortOrder: 1,
      })
      .returning();

    const [optSpice] = await db
      .insert(menuOptions)
      .values({
        restaurantId: restaurant.id,
        menuItemId: tempItem.id,
        name: "ความเผ็ด",
        optionType: "spice",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 2,
      })
      .returning();

    const [valSpicy] = await db
      .insert(menuOptionValues)
      .values({
        optionId: optSpice.id,
        name: "เผ็ดมาก",
        priceDelta: "0.00",
        isDefault: true,
        sortOrder: 1,
      })
      .returning();

    const idempotencyKey = `test-${crypto.randomUUID()}`;
    const reqBody = {
      idempotencyKey,
      tableNumber: "5",
      customerName: "ทดสอบ",
      customerNote: "ไม่ใส่ผงชูรส",
      items: [
        {
          menuItemId: tempItem.id,
          quantity: 2,
          optionValueIds: [valBeef.id, valSpicy.id],
          specialInstructions: "แยกน้ำแกง",
        },
      ],
    };

    const req1 = new NextRequest(
      `http://localhost:3000/api/public/${slug}/orders`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
        body: JSON.stringify(reqBody),
      },
    );
    const res1 = await postOrder(req1, { params: Promise.resolve({ slug }) });
    expect(res1.status).toBe(201);
    const body1 = await res1.json();
    createdOrderIds.push(body1.order.id);

    // Server-side calculation: (60 + 25) * 2 = 170
    expect(body1.order.totalAmount).toBe(170);
    expect(body1.order.orderNumber).toMatch(/^\d{3,}$/);
    expect(body1.order.items).toHaveLength(1);
    expect(body1.order.items[0].itemNameSnapshot).toBe("เมนูทดสอบประวัติ");
    expect(body1.order.items[0].specialInstructions).toBe("แยกน้ำแกง");
    expect(body1.order.items[0].options).toHaveLength(2);

    // Idempotent replay with same key returns 200 and same order ID
    const reqReplay = new NextRequest(
      `http://localhost:3000/api/public/${slug}/orders`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify(reqBody),
      },
    );
    const resReplay = await postOrder(reqReplay, {
      params: Promise.resolve({ slug }),
    });
    expect(resReplay.status).toBe(200);
    const bodyReplay = await resReplay.json();
    expect(bodyReplay.reused).toBe(true);
    expect(bodyReplay.order.id).toBe(body1.order.id);

    // Public token guard: missing or wrong token gets 403
    const badReq = new NextRequest(
      `http://localhost:3000/api/public/${slug}/orders/${body1.order.id}?token=wrong`,
    );
    const badRes = await getOrder(badReq, {
      params: Promise.resolve({ slug, orderId: body1.order.id }),
    });
    expect(badRes.status).toBe(403);

    // Mutate menu item name & price, then delete menu item -> historical order snapshot stays intact!
    await db
      .update(menuItems)
      .set({ name: "ชื่อใหม่ที่ถูกแก้", basePrice: "999.00" })
      .where(eq(menuItems.id, tempItem.id));
    await db.delete(menuItems).where(eq(menuItems.id, tempItem.id));
    tempItemId = null;

    const goodReq = new NextRequest(
      `http://localhost:3000/api/public/${slug}/orders/${body1.order.id}?token=${body1.order.publicToken}`,
    );
    const goodRes = await getOrder(goodReq, {
      params: Promise.resolve({ slug, orderId: body1.order.id }),
    });
    expect(goodRes.status).toBe(200);
    const goodBody = await goodRes.json();
    expect(goodBody.order.totalAmount).toBe(170);
    expect(goodBody.order.items[0].itemNameSnapshot).toBe("เมนูทดสอบประวัติ");
    expect(goodBody.order.items[0].basePriceSnapshot).toBe(60);
    expect(goodBody.order.items[0].options[0].valueNameSnapshot).toBeDefined();
  });
});
