import { inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import {
  GET as getAdminCategories,
  POST as postAdminCategory,
} from "@/app/api/admin/categories/route";
import { PATCH as patchReorderCategories } from "@/app/api/admin/categories/reorder/route";
import { POST as postAdminMenuItem } from "@/app/api/admin/menu-items/route";
import { POST as postPublicOrder } from "@/app/api/public/[slug]/orders/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { categories, db, menuItems, orders, pool } from "@/lib/db";
import { formatLineOrderMessage } from "@/lib/line";
import { getPublicMenuBySlug } from "@/lib/menu-queries";
import { resetRateLimit } from "@/lib/rate-limit";

const TEST_SLUG = "khnomjeen-banrao";
const createdOrderIds: string[] = [];
const createdItemIds: string[] = [];
const createdCategoryIds: string[] = [];

async function loginAs(email: string, password: string): Promise<string> {
  resetRateLimit("auth-login:");
  const req = new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "127.0.0.22",
    },
    body: JSON.stringify({ email, password }),
  });
  const res = await loginRoute(req);
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status}`);
  }
  const token = res.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    throw new Error(`Missing session cookie for ${email}`);
  }
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

describe("Category reordering & food size option", () => {
  let ownerCookie = "";
  let staffCookie = "";
  let originalCategoryIds: string[] = [];

  beforeAll(async () => {
    ownerCookie = await loginAs("owner@banrao.th", "Admin1234!");
    staffCookie = await loginAs("staff@banrao.th", "Staff1234!");

    const initialRes = await getAdminCategories(
      new NextRequest("http://localhost:3000/api/admin/categories", {
        headers: { cookie: ownerCookie },
      }),
    );
    expect(initialRes.status).toBe(200);
    const initialJson = await initialRes.json();
    originalCategoryIds = (
      initialJson.categories as Array<{ id: string }>
    ).map((c) => c.id);
  });

  afterAll(async () => {
    if (createdOrderIds.length > 0) {
      await db.delete(orders).where(inArray(orders.id, createdOrderIds));
    }
    if (createdItemIds.length > 0) {
      await db.delete(menuItems).where(inArray(menuItems.id, createdItemIds));
    }
    if (createdCategoryIds.length > 0) {
      await db
        .delete(categories)
        .where(inArray(categories.id, createdCategoryIds));
    }
    if (originalCategoryIds.length > 0) {
      await patchReorderCategories(
        new NextRequest("http://localhost:3000/api/admin/categories/reorder", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            cookie: ownerCookie,
          },
          body: JSON.stringify({ orderedIds: originalCategoryIds }),
        }),
      );
    }
    resetRateLimit();
    await pool.end();
  });

  it("reorders categories for storefront 'All' view and supports 'size' (ธรรมดา/พิเศษ) options", async () => {
    // 1) Create two categories without sortOrder -> should append in ascending order
    const cat1Res = await postAdminCategory(
      new NextRequest("http://localhost:3000/api/admin/categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          name: "หมวดทดสอบลำดับ 1",
          nameEn: "Test Order Cat 1",
          isActive: true,
        }),
      }),
    );
    expect(cat1Res.status).toBe(201);
    const cat1 = (await cat1Res.json()).category;
    createdCategoryIds.push(cat1.id);

    const cat2Res = await postAdminCategory(
      new NextRequest("http://localhost:3000/api/admin/categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          name: "หมวดทดสอบลำดับ 2",
          nameEn: "Test Order Cat 2",
          isActive: true,
        }),
      }),
    );
    expect(cat2Res.status).toBe(201);
    const cat2 = (await cat2Res.json()).category;
    createdCategoryIds.push(cat2.id);

    expect(cat2.sortOrder).toBeGreaterThan(cat1.sortOrder);

    // 2) Auth & validation guards on PATCH /api/admin/categories/reorder
    const unauthRes = await patchReorderCategories(
      new NextRequest("http://localhost:3000/api/admin/categories/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: [cat2.id, cat1.id] }),
      }),
    );
    expect(unauthRes.status).toBe(401);

    const staffRes = await patchReorderCategories(
      new NextRequest("http://localhost:3000/api/admin/categories/reorder", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: staffCookie,
        },
        body: JSON.stringify({ orderedIds: [cat2.id, cat1.id] }),
      }),
    );
    expect(staffRes.status).toBe(403);

    const dupRes = await patchReorderCategories(
      new NextRequest("http://localhost:3000/api/admin/categories/reorder", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({ orderedIds: [cat2.id, cat2.id] }),
      }),
    );
    expect(dupRes.status).toBe(400);

    const foreignRes = await patchReorderCategories(
      new NextRequest("http://localhost:3000/api/admin/categories/reorder", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          orderedIds: ["00000000-0000-4000-8000-000000000099"],
        }),
      }),
    );
    expect(foreignRes.status).toBe(400);

    // 3) Owner moves cat2 to position #1 (top) and cat1 to position #2
    const reorderRes = await patchReorderCategories(
      new NextRequest("http://localhost:3000/api/admin/categories/reorder", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          orderedIds: [cat2.id, cat1.id, ...originalCategoryIds],
        }),
      }),
    );
    expect(reorderRes.status).toBe(200);
    const reordered = await reorderRes.json();
    expect(reordered.categories[0].id).toBe(cat2.id);
    expect(reordered.categories[0].sortOrder).toBe(1);
    expect(reordered.categories[1].id).toBe(cat1.id);
    expect(reordered.categories[1].sortOrder).toBe(2);

    // Confirm storefront menu reflects exact category order
    const publicMenuBeforeItem = await getPublicMenuBySlug(TEST_SLUG);
    expect(publicMenuBeforeItem).not.toBeNull();
    expect(publicMenuBeforeItem!.categories[0].id).toBe(cat2.id);
    expect(publicMenuBeforeItem!.categories[1].id).toBe(cat1.id);

    // 4) Create menu item under cat2 with "size" (ธรรมดา/พิเศษ) at sortOrder 1 and "spice" at sortOrder 2
    const itemRes = await postAdminMenuItem(
      new NextRequest("http://localhost:3000/api/admin/menu-items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          categoryId: cat2.id,
          name: "ก๋วยเตี๋ยวทดสอบขนาด",
          nameEn: "Size Test Noodles",
          basePrice: 50,
          isAvailable: true,
          sortOrder: 1,
          options: [
            {
              name: "ขนาดอาหาร",
              nameEn: "Size",
              optionType: "size",
              selectionType: "single",
              isRequired: true,
              minSelect: 1,
              maxSelect: 1,
              sortOrder: 1,
              values: [
                {
                  name: "ธรรมดา",
                  nameEn: "Regular",
                  priceDelta: 0,
                  isDefault: true,
                  isAvailable: true,
                  sortOrder: 1,
                },
                {
                  name: "พิเศษ",
                  nameEn: "Special",
                  priceDelta: 10,
                  isDefault: false,
                  isAvailable: true,
                  sortOrder: 2,
                },
              ],
            },
            {
              name: "ระดับความเผ็ด",
              nameEn: "Spice Level",
              optionType: "spice",
              selectionType: "single",
              isRequired: true,
              minSelect: 1,
              maxSelect: 1,
              sortOrder: 2,
              values: [
                {
                  name: "เผ็ดกลาง",
                  nameEn: "Medium Spicy",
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
    createdItemIds.push(createdItem.id);

    expect(createdItem.options).toHaveLength(2);
    expect(createdItem.options[0].optionType).toBe("size");

    // 5) Check storefront payload has size group first, then place order with พิเศษ (+฿10)
    const publicMenu = await getPublicMenuBySlug(TEST_SLUG);
    const pubItem = publicMenu!.items.find((i) => i.id === createdItem.id);
    expect(pubItem).toBeDefined();
    expect(pubItem!.options[0].optionType).toBe("size");
    const specialVal = pubItem!.options[0].values.find(
      (v) => v.name === "พิเศษ",
    );
    const spiceVal = pubItem!.options[1].values[0];
    expect(specialVal).toBeDefined();
    expect(specialVal!.priceDelta).toBe(10);

    resetRateLimit("public-order:");
    const orderRes = await postPublicOrder(
      new NextRequest(`http://localhost:3000/api/public/${TEST_SLUG}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "10.20.0.15",
        },
        body: JSON.stringify({
          idempotencyKey: `size-test-${crypto.randomUUID()}`,
          tableNumber: "S1",
          customerName: "ทดสอบขนาดพิเศษ",
          items: [
            {
              menuItemId: pubItem!.id,
              quantity: 1,
              optionValueIds: [specialVal!.id, spiceVal.id],
            },
          ],
        }),
      }),
      { params: Promise.resolve({ slug: TEST_SLUG }) },
    );
    expect(orderRes.status).toBe(201);
    const order = (await orderRes.json()).order;
    createdOrderIds.push(order.id);

    expect(order.totalAmount).toBe(60);
    const orderedSizeOpt = order.items[0].options.find(
      (o: { optionTypeSnapshot: string }) => o.optionTypeSnapshot === "size",
    );
    expect(orderedSizeOpt).toBeDefined();
    expect(orderedSizeOpt.valueNameSnapshot).toBe("พิเศษ");
    expect(orderedSizeOpt.priceDeltaSnapshot).toBe(10);

    const lineMsg = formatLineOrderMessage(order);
    expect(lineMsg).toContain("- ขนาด: พิเศษ (+฿10)");
    expect(lineMsg.indexOf("- ขนาด:")).toBeLessThan(
      lineMsg.indexOf("- ระดับความเผ็ด:"),
    );
  });
});
