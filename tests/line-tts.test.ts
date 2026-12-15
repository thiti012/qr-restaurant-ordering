import { afterAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "../db";
import { orders, restaurants, restaurantSettings } from "../db/schema";
import { decryptSecret, encryptSecret } from "../src/lib/crypto";
import {
  formatLineOrderMessage,
  sendOrderLineNotification,
} from "../src/lib/line";
import { getPublicMenuBySlug } from "../src/lib/menu-queries";
import { buildThaiOrderAnnouncement } from "../src/lib/tts";
import { POST as postPublicOrder } from "../src/app/api/public/[slug]/orders/route";
import { resetRateLimit } from "../src/lib/rate-limit";

describe("Phase 6: LINE Notification Recovery, Crypto, and Thai TTS", () => {
  const createdOrderIds: string[] = [];
  let originalSettings: typeof restaurantSettings.$inferSelect | null = null;

  afterAll(async () => {
    for (const id of createdOrderIds) {
      await db.delete(orders).where(eq(orders.id, id));
    }
    if (originalSettings) {
      await db
        .update(restaurantSettings)
        .set({
          lineEnabled: originalSettings.lineEnabled,
          lineTargetId: originalSettings.lineTargetId,
          lineChannelAccessTokenEncrypted:
            originalSettings.lineChannelAccessTokenEncrypted,
        })
        .where(eq(restaurantSettings.id, originalSettings.id));
    }
    resetRateLimit();
    await pool.end();
  });

  it("encrypts and decrypts LINE channel tokens cleanly", () => {
    const token = "LINE_CHANNEL_ACCESS_TOKEN_SAMPLE_123456";
    const encrypted = encryptSecret(token);
    expect(encrypted).not.toContain(token);
    expect(decryptSecret(encrypted)).toBe(token);
  });

  it("formats Thai TTS announcement accurately", () => {
    const text = buildThaiOrderAnnouncement({
      orderNumber: "001",
      tableNumber: null,
      totalAmount: 120,
      items: [
        {
          id: "1",
          menuItemId: "m1",
          itemNameSnapshot: "ขนมจีนน้ำเงี้ยว",
          basePriceSnapshot: 60,
          optionsTotalSnapshot: 0,
          unitPriceSnapshot: 60,
          quantity: 2,
          lineTotal: 120,
          isComped: false,
          compReason: null,
          specialInstructions: null,
          options: [],
        },
      ],
    });
    expect(text).toBe(
      "มีออเดอร์ใหม่ หมายเลข 001 ขนมจีนน้ำเงี้ยว 2 รายการ รวม 120 บาท",
    );
  });

  it("formats LINE order notification with all required fields and recovers from LINE HTTP failure", async () => {
    const slug = "khnomjeen-banrao";
    const [restaurant] = await db
      .select()
      .from(restaurants)
      .where(eq(restaurants.slug, slug));
    const [settings] = await db
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.restaurantId, restaurant.id));
    originalSettings = settings;

    const menu = await getPublicMenuBySlug(slug);
    const namNgiao = menu!.items.find((i) => i.name === "ขนมจีนน้ำเงี้ยว")!;
    const proteinOpt = namNgiao.options.find((o) => o.optionType === "protein")!;
    const spiceOpt = namNgiao.options.find((o) => o.optionType === "spice")!;
    const addonOpt = namNgiao.options.find((o) => o.optionType === "addon")!;

    const createRes = await postPublicOrder(
      new NextRequest(`http://localhost:3000/api/public/${slug}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "10.3.0.1",
        },
        body: JSON.stringify({
          idempotencyKey: `line-test-${Date.now()}`,
          tableNumber: "7",
          items: [
            {
              menuItemId: namNgiao.id,
              quantity: 1,
              optionValueIds: [
                proteinOpt.values[0].id,
                spiceOpt.values[2].id,
                addonOpt.values[0].id,
              ],
              specialInstructions: "แยกน้ำแกง ไม่ใส่ผัก",
            },
          ],
        }),
      }),
      { params: Promise.resolve({ slug }) },
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    createdOrderIds.push(created.order.id);

    const formatted = formatLineOrderMessage(created.order);
    expect(formatted).toContain(`#${created.order.orderNumber}`);
    expect(formatted).toContain("ขนมจีนน้ำเงี้ยว");
    expect(formatted).toContain(proteinOpt.values[0].name);
    expect(formatted).toContain(spiceOpt.values[2].name);
    expect(formatted).toContain(addonOpt.values[0].name);
    expect(formatted).toContain("แยกน้ำแกง ไม่ใส่ผัก");
    expect(formatted).toContain("฿");

    // Enable LINE with encrypted token
    await db
      .update(restaurantSettings)
      .set({
        lineEnabled: true,
        lineTargetId: "U_TEST_TARGET_123",
        lineChannelAccessTokenEncrypted: encryptSecret("test-line-token"),
      })
      .where(eq(restaurantSettings.id, settings.id));

    // Simulate LINE HTTP 500 failure -> order preserved, status = failed
    const failingFetch = vi.fn().mockResolvedValue(
      new Response("Internal Server Error", { status: 500 }),
    ) as unknown as typeof fetch;

    const failResult = await sendOrderLineNotification(
      created.order.id,
      failingFetch,
    );
    expect(failResult.status).toBe("failed");
    expect(failResult.error).toContain("500");

    const [afterFail] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, created.order.id));
    expect(afterFail.lineNotifyStatus).toBe("failed");
    expect(afterFail.lineNotifyAttempts).toBe(1);

    // Retry with mocked HTTP 200 -> status = sent
    const okFetch = vi.fn().mockResolvedValue(
      new Response("{}", { status: 200 }),
    ) as unknown as typeof fetch;

    const retryResult = await sendOrderLineNotification(
      created.order.id,
      okFetch,
    );
    expect(retryResult.status).toBe("sent");

    const [afterRetry] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, created.order.id));
    expect(afterRetry.lineNotifyStatus).toBe("sent");
    expect(afterRetry.lineNotifyAttempts).toBe(2);
    expect(afterRetry.lineNotifiedAt).not.toBeNull();
  });
});
