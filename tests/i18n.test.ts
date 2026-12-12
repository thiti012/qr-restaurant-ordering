import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "../db";
import { categories, menuItems, orders, restaurants } from "../db/schema";
import { POST as loginHandler } from "../src/app/api/auth/login/route";
import { POST as postCategory } from "../src/app/api/admin/categories/route";
import { PATCH as patchCategory } from "../src/app/api/admin/categories/[id]/route";
import { POST as postMenuItem } from "../src/app/api/admin/menu-items/route";
import { PATCH as patchMenuItem } from "../src/app/api/admin/menu-items/[id]/route";
import {
  GET as getSettings,
  PUT as putSettings,
} from "../src/app/api/admin/settings/route";
import { POST as postPublicOrder } from "../src/app/api/public/[slug]/orders/route";
import { GET as getPublicOrder } from "../src/app/api/public/[slug]/orders/[orderId]/route";
import {
  getQuickChipInsertValue,
  isQuickChipSelected,
  localizeOptionalText,
  localizeText,
  normalizeLocale,
  QUICK_SPECIAL_CHIPS,
  toggleQuickChipInText,
  translatePublicApiError,
} from "../src/lib/i18n";
import { getPublicMenuBySlug } from "../src/lib/menu-queries";
import { getOrderStatusMeta } from "../src/lib/order-status";
import { resetRateLimit } from "../src/lib/rate-limit";
import { formatLocalizedDateTime } from "../src/lib/time";

async function loginAsOwner(): Promise<string> {
  const res = await loginHandler(
    new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": `10.9.0.${Math.floor(Math.random() * 200)}`,
      },
      body: JSON.stringify({
        email: "owner@banrao.th",
        password: "Admin1234!",
      }),
    }),
  );
  expect(res.status).toBe(200);
  return res.headers.get("set-cookie")!.split(";")[0];
}

describe("i18n helpers, English DB translations, Admin CRUD, and Order snapshots", () => {
  let createdCategoryId: string | null = null;
  let createdItemId: string | null = null;
  let createdOrderId: string | null = null;
  let originalRestaurant: typeof restaurants.$inferSelect | null = null;

  afterAll(async () => {
    if (createdOrderId) {
      await db.delete(orders).where(eq(orders.id, createdOrderId));
    }
    if (createdItemId) {
      await db.delete(menuItems).where(eq(menuItems.id, createdItemId));
    }
    if (createdCategoryId) {
      await db.delete(categories).where(eq(categories.id, createdCategoryId));
    }
    if (originalRestaurant) {
      await db
        .update(restaurants)
        .set({
          name: originalRestaurant.name,
          nameEn: originalRestaurant.nameEn,
          description: originalRestaurant.description,
          descriptionEn: originalRestaurant.descriptionEn,
          address: originalRestaurant.address,
          addressEn: originalRestaurant.addressEn,
        })
        .where(eq(restaurants.id, originalRestaurant.id));
    }
    resetRateLimit();
    await pool.end();
  });

  it("normalizes locales, localizes text with fallback dictionary, and translates errors", () => {
    expect(normalizeLocale("en")).toBe("en");
    expect(normalizeLocale("EN-US")).toBe("en");
    expect(normalizeLocale("th")).toBe("th");
    expect(normalizeLocale(null)).toBe("th");

    expect(localizeText("ขนมจีนน้ำเงี้ยว", "Custom EN", "th")).toBe(
      "ขนมจีนน้ำเงี้ยว",
    );
    expect(localizeText("ขนมจีนน้ำเงี้ยว", "Custom EN", "en")).toBe(
      "Custom EN",
    );
    expect(localizeText("ขนมจีนน้ำเงี้ยว", null, "en")).toBe(
      "Kanom Jeen Nam Ngiao (Northern Thai Pork & Tomato Noodle Soup)",
    );
    expect(localizeText("เมนูใหม่ไม่เคยแปล", null, "en")).toBe(
      "เมนูใหม่ไม่เคยแปล",
    );
    expect(localizeOptionalText(null, null, "en")).toBeNull();
    expect(localizeOptionalText("ไม่เผ็ด", null, "en")).toBe("Not Spicy");

    const chip = QUICK_SPECIAL_CHIPS[0];
    expect(getQuickChipInsertValue(chip, "th")).toBe("ไม่ใส่ผัก");
    expect(getQuickChipInsertValue(chip, "en")).toBe(
      "No vegetables (ไม่ใส่ผัก)",
    );
    const added = toggleQuickChipInText("", chip, "en");
    expect(added).toBe("No vegetables (ไม่ใส่ผัก)");
    expect(isQuickChipSelected(added, chip)).toBe(true);
    expect(toggleQuickChipInText(added, chip, "th")).toBe("");

    expect(
      translatePublicApiError('ขออภัย "ขนมจีนน้ำเงี้ยว" หมดชั่วคราวแล้ว', "en"),
    ).toContain("temporarily sold out");
    expect(
      translatePublicApiError(
        'กรุณาเลือก "ระดับความเผ็ด" สำหรับเมนู "ขนมจีนน้ำเงี้ยว"',
        "en",
      ),
    ).toContain('Please select "Spice Level"');

    const statusEn = getOrderStatusMeta("preparing", "en");
    expect(statusEn.label).toBe("Preparing");
    expect(statusEn.description).toContain("kitchen");

    const dtEn = formatLocalizedDateTime("2026-12-12T05:00:00.000Z", "en");
    expect(dtEn).toContain("2026");
  });

  it("loads English translations from DB for seeded restaurant, categories, menu items, and options", async () => {
    const menu = await getPublicMenuBySlug("khnomjeen-banrao");
    expect(menu).not.toBeNull();
    expect(menu!.restaurant.nameEn).toBe("Baan Rao Kanom Jeen");
    expect(menu!.restaurant.addressEn).toContain("Chiang Mai");

    const noodlesCat = menu!.categories.find((c) => c.name === "ขนมจีน");
    expect(noodlesCat?.nameEn).toBe("Kanom Jeen (Thai Rice Noodles)");

    const namNgiao = menu!.items.find((i) => i.name === "ขนมจีนน้ำเงี้ยว");
    expect(namNgiao?.nameEn).toContain("Nam Ngiao");
    const spiceOpt = namNgiao?.options.find((o) => o.optionType === "spice");
    expect(spiceOpt?.nameEn).toBe("Spice Level");
    expect(spiceOpt?.values.map((v) => v.nameEn)).toEqual(
      expect.arrayContaining([
        "Not Spicy",
        "Mild",
        "Medium Spicy",
        "Very Spicy",
      ]),
    );
  });

  it("supports Admin English CRUD and snapshots English order names while preserving Thai snapshots", async () => {
    const [rest] = await db
      .select()
      .from(restaurants)
      .where(eq(restaurants.slug, "khnomjeen-banrao"));
    originalRestaurant = rest;

    const ownerCookie = await loginAsOwner();

    // 1. Update restaurant settings with English fields and verify GET
    const putSettRes = await putSettings(
      new NextRequest("http://localhost:3000/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({
          name: rest.name,
          nameEn: "Baan Rao EN Test",
          description: rest.description,
          descriptionEn: "EN Desc Test",
          phone: rest.phone,
          address: rest.address,
          addressEn: "EN Addr Test",
          lineEnabled: false,
          ttsEnabledDefault: true,
          currencySymbol: "฿",
          defaultTablesCount: 10,
        }),
      }),
    );
    expect(putSettRes.status).toBe(200);
    const getSettRes = await getSettings(
      new NextRequest("http://localhost:3000/api/admin/settings", {
        headers: { cookie: ownerCookie },
      }),
    );
    const getSettData = await getSettRes.json();
    expect(getSettData.restaurant.nameEn).toBe("Baan Rao EN Test");

    // 2. Create & patch category with English fields
    const catRes = await postCategory(
      new NextRequest("http://localhost:3000/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({
          name: "หมวดทดสอบ EN",
          nameEn: "Test EN Category",
          description: "คำอธิบาย",
          descriptionEn: "Test EN Category Desc",
          sortOrder: 90,
          isActive: true,
        }),
      }),
    );
    expect(catRes.status).toBe(201);
    const catData = await catRes.json();
    createdCategoryId = catData.category.id;
    expect(catData.category.nameEn).toBe("Test EN Category");

    const catPatchRes = await patchCategory(
      new NextRequest(
        `http://localhost:3000/api/admin/categories/${createdCategoryId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", cookie: ownerCookie },
          body: JSON.stringify({ nameEn: "Updated EN Category" }),
        },
      ),
      { params: Promise.resolve({ id: createdCategoryId! }) },
    );
    expect(catPatchRes.status).toBe(200);
    const catPatchData = await catPatchRes.json();
    expect(catPatchData.category.nameEn).toBe("Updated EN Category");

    // 3. Create & patch menu item with English option translations
    const itemRes = await postMenuItem(
      new NextRequest("http://localhost:3000/api/admin/menu-items", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({
          categoryId: createdCategoryId,
          name: "เมนูทดสอบ EN",
          nameEn: "Test EN Dish",
          description: "อร่อย",
          descriptionEn: "Delicious test dish",
          basePrice: 80,
          isAvailable: true,
          sortOrder: 1,
          options: [
            {
              name: "เลือกความเผ็ด",
              nameEn: "Choose Spice",
              optionType: "spice",
              selectionType: "single",
              isRequired: true,
              minSelect: 1,
              maxSelect: 1,
              sortOrder: 1,
              values: [
                {
                  name: "เผ็ดมาก",
                  nameEn: "Extra Spicy",
                  priceDelta: 0,
                  isDefault: true,
                  isAvailable: true,
                  sortOrder: 1,
                },
              ],
            },
          ],
        }),
      }),
    );
    expect(itemRes.status).toBe(201);
    const createdItem = (await itemRes.json()).item;
    createdItemId = createdItem.id;
    expect(createdItem.nameEn).toBe("Test EN Dish");
    expect(createdItem.options[0].nameEn).toBe("Choose Spice");
    expect(createdItem.options[0].values[0].nameEn).toBe("Extra Spicy");

    const patchItemRes = await patchMenuItem(
      new NextRequest(
        `http://localhost:3000/api/admin/menu-items/${createdItemId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", cookie: ownerCookie },
          body: JSON.stringify({ nameEn: "Updated EN Dish" }),
        },
      ),
      { params: Promise.resolve({ id: createdItemId! }) },
    );
    expect(patchItemRes.status).toBe(200);
    expect((await patchItemRes.json()).item.nameEn).toBe("Updated EN Dish");

    // 4. Create public order -> Thai snapshots preserved AND English snapshots saved
    const orderRes = await postPublicOrder(
      new NextRequest(
        "http://localhost:3000/api/public/khnomjeen-banrao/orders",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "10.9.0.99",
          },
          body: JSON.stringify({
            idempotencyKey: `i18n-order-${Date.now()}`,
            tableNumber: "8",
            items: [
              {
                menuItemId: createdItem.id,
                quantity: 1,
                optionValueIds: [createdItem.options[0].values[0].id],
                specialInstructions: "No vegetables (ไม่ใส่ผัก)",
              },
            ],
          }),
        },
      ),
      { params: Promise.resolve({ slug: "khnomjeen-banrao" }) },
    );
    const orderPayload = await orderRes.json();
    expect(orderRes.status, JSON.stringify(orderPayload)).toBe(201);
    const createdOrder = orderPayload.order;
    createdOrderId = createdOrder.id;

    expect(createdOrder.items[0].itemNameSnapshot).toBe("เมนูทดสอบ EN");
    expect(createdOrder.items[0].itemNameEnSnapshot).toBe("Updated EN Dish");
    expect(createdOrder.items[0].options[0].optionNameSnapshot).toBe(
      "เลือกความเผ็ด",
    );
    expect(createdOrder.items[0].options[0].optionNameEnSnapshot).toBe(
      "Choose Spice",
    );
    expect(createdOrder.items[0].options[0].valueNameSnapshot).toBe("เผ็ดมาก");
    expect(createdOrder.items[0].options[0].valueNameEnSnapshot).toBe(
      "Extra Spicy",
    );

    // Fetch back via public order endpoint and confirm English snapshots persist
    const fetchedOrderRes = await getPublicOrder(
      new NextRequest(
        `http://localhost:3000/api/public/khnomjeen-banrao/orders/${createdOrder.id}?token=${encodeURIComponent(createdOrder.publicToken)}`,
      ),
      {
        params: Promise.resolve({
          slug: "khnomjeen-banrao",
          orderId: createdOrder.id,
        }),
      },
    );
    expect(fetchedOrderRes.status).toBe(200);
    const fetchedOrder = (await fetchedOrderRes.json()).order;
    expect(fetchedOrder.items[0].itemNameEnSnapshot).toBe("Updated EN Dish");
    expect(fetchedOrder.items[0].options[0].valueNameEnSnapshot).toBe(
      "Extra Spicy",
    );
  });
});
