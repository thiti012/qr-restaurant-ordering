import { inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { GET as getAnalytics } from "@/app/api/admin/analytics/route";
import {
  PATCH as patchAdminOrder,
  PUT as putAdminOrder,
} from "@/app/api/admin/orders/[id]/route";
import { POST as postPublicOrder } from "@/app/api/public/[slug]/orders/route";
import { db, orders, pool } from "@/lib/db";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { getPublicMenuBySlug } from "@/lib/menu-queries";
import { resetRateLimit } from "@/lib/rate-limit";
import { getBangkokDateString } from "@/lib/time";

const TEST_SLUG = "khnomjeen-banrao";
const createdOrderIds: string[] = [];

async function loginAs(email: string, password: string): Promise<string> {
  resetRateLimit("auth-login:");
  const req = new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "127.0.0.10",
    },
    body: JSON.stringify({ email, password }),
  });
  const res = await loginRoute(req);
  if (res.status !== 200) {
    const body = await res.text();
    throw new Error(`Login failed for ${email}: ${res.status} ${body}`);
  }
  const token = res.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    throw new Error(`Missing ${SESSION_COOKIE_NAME} cookie for ${email}`);
  }
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

function pickDefaultOptionValueIds(
  item: NonNullable<Awaited<ReturnType<typeof getPublicMenuBySlug>>>["items"][number],
): { optionValueIds: string[]; extraUnitPrice: number } {
  const optionValueIds: string[] = [];
  let extraUnitPrice = 0;

  for (const opt of item.options) {
    const availableValues = opt.values.filter((v) => v.isAvailable !== false);
    if (availableValues.length === 0) continue;

    const minNeeded = opt.isRequired ? Math.max(1, opt.minSelect ?? 1) : (opt.minSelect ?? 0);
    if (minNeeded === 0) continue;

    const defaults = availableValues.filter((v) => v.isDefault);
    const chosen: typeof availableValues = [];
    for (const val of [...defaults, ...availableValues]) {
      if (chosen.some((c) => c.id === val.id)) continue;
      chosen.push(val);
      if (chosen.length >= minNeeded) break;
    }

    for (const val of chosen) {
      optionValueIds.push(val.id);
      extraUnitPrice += Number(val.priceDelta);
    }
  }

  return { optionValueIds, extraUnitPrice };
}

function pickAlternateOptionValueIds(
  item: NonNullable<Awaited<ReturnType<typeof getPublicMenuBySlug>>>["items"][number],
  currentIds: string[],
): string[] {
  const currentSet = new Set(currentIds);
  const nextIds: string[] = [];

  for (const opt of item.options) {
    const availableValues = opt.values.filter((v) => v.isAvailable !== false);
    if (availableValues.length === 0) continue;

    const minNeeded = opt.isRequired ? Math.max(1, opt.minSelect ?? 1) : (opt.minSelect ?? 0);
    if (minNeeded === 0) continue;

    const alternate = availableValues.find((v) => !currentSet.has(v.id));
    if (alternate && opt.selectionType === "single") {
      nextIds.push(alternate.id);
    } else {
      const defaults = availableValues.filter((v) => currentSet.has(v.id));
      for (const v of [...defaults, ...availableValues]) {
        if (!nextIds.includes(v.id)) {
          nextIds.push(v.id);
        }
        if (nextIds.filter((id) => opt.values.some((ov) => ov.id === id)).length >= minNeeded) {
          break;
        }
      }
    }
  }

  return nextIds;
}

async function createPublicOrder(params: {
  menuItemId: string;
  optionValueIds: string[];
  quantity?: number;
  tableNumber: string;
  customerName: string;
}) {
  resetRateLimit("public-order:");
  const req = new NextRequest(
    `http://localhost:3000/api/public/${TEST_SLUG}/orders`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": `10.10.0.${Math.floor(Math.random() * 200) + 1}`,
      },
      body: JSON.stringify({
        idempotencyKey: `bill-test-${crypto.randomUUID()}`,
        tableNumber: params.tableNumber,
        customerName: params.customerName,
        items: [
          {
            menuItemId: params.menuItemId,
            quantity: params.quantity ?? 1,
            optionValueIds: params.optionValueIds,
          },
        ],
      }),
    },
  );
  const res = await postPublicOrder(req, {
    params: Promise.resolve({ slug: TEST_SLUG }),
  });
  expect(res.status).toBe(201);
  const json = await res.json();
  createdOrderIds.push(json.order.id);
  return json.order;
}

describe("Order bill finalization & analytics API", () => {
  let ownerCookie = "";
  let staffCookie = "";

  beforeAll(async () => {
    ownerCookie = await loginAs("owner@banrao.th", "Admin1234!");
    staffCookie = await loginAs("staff@banrao.th", "Staff1234!");
  });

  afterAll(async () => {
    if (createdOrderIds.length > 0) {
      await db.delete(orders).where(inArray(orders.id, createdOrderIds));
    }
    resetRateLimit();
    await pool.end();
  });

  it("supports bill item option/price edits, splitting, RBAC, and adjustedOrders analytics", async () => {
    const menu = await getPublicMenuBySlug(TEST_SLUG);
    expect(menu).not.toBeNull();
    const availableItems = menu!.items.filter((i) => i.isAvailable);
    expect(availableItems.length).toBeGreaterThanOrEqual(2);

    const mainItem =
      availableItems.find((i) => i.name.includes("น้ำเงี้ยว") && i.options.length > 0) ??
      availableItems.find((i) => i.options.length > 0) ??
      availableItems[0];
    const secondItem =
      availableItems.find((i) => i.id !== mainItem.id && i.options.length === 0) ??
      availableItems.find((i) => i.id !== mainItem.id)!;

    const mainPick = pickDefaultOptionValueIds(mainItem);
    const altMainOptionIds = pickAlternateOptionValueIds(
      mainItem,
      mainPick.optionValueIds,
    );
    const secondPick = pickDefaultOptionValueIds(secondItem);
    const secondExpectedUnitPrice =
      Number(secondItem.basePrice) + secondPick.extraUnitPrice;

    // Capture baseline analytics BEFORE inserting test orders
    const baselineRes = await getAnalytics(
      new NextRequest("http://localhost:3000/api/admin/analytics?range=today", {
        headers: { cookie: ownerCookie },
      }),
    );
    expect(baselineRes.status).toBe(200);
    const baseline = await baselineRes.json();

    // Create 3 test orders: orderA (qty 2 for split/edit), orderB (cancelled), orderC (pending)
    const orderA = await createPublicOrder({
      menuItemId: mainItem.id,
      optionValueIds: mainPick.optionValueIds,
      quantity: 2,
      tableNumber: "T1",
      customerName: "ลูกค้าทดสอบ A",
    });
    const orderB = await createPublicOrder({
      menuItemId: mainItem.id,
      optionValueIds: mainPick.optionValueIds,
      tableNumber: "T2",
      customerName: "ลูกค้าทดสอบ B",
    });
    const orderC = await createPublicOrder({
      menuItemId: mainItem.id,
      optionValueIds: mainPick.optionValueIds,
      tableNumber: "T3",
      customerName: "ลูกค้าทดสอบ C",
    });

    const firstExistingItem = orderA.items[0];
    expect(firstExistingItem.quantity).toBe(2);
    expect(firstExistingItem.unitPriceSnapshot).toBeGreaterThan(0);

    const splitEditedUnitPrice = Math.max(
      10,
      Number((firstExistingItem.unitPriceSnapshot - 10).toFixed(2)),
    );

    // 1) Staff closes active orderA via PUT: split 2 dishes into 1 unchanged + 1 edited (option swap + unitPriceOverride), add menu item, add custom item, discount 10
    const staffCloseReq = new NextRequest(
      `http://localhost:3000/api/admin/orders/${orderA.id}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          cookie: staffCookie,
        },
        body: JSON.stringify({
          items: [
            {
              kind: "existing",
              orderItemId: firstExistingItem.id,
              quantity: 1,
              isComped: false,
            },
            {
              kind: "menu",
              menuItemId: mainItem.id,
              optionValueIds: altMainOptionIds,
              unitPriceOverride: splitEditedUnitPrice,
              quantity: 1,
              isComped: false,
              specialInstructions: "ไม่ได้เพิ่มไข่ดาว",
            },
            {
              kind: "menu",
              menuItemId: secondItem.id,
              optionValueIds: secondPick.optionValueIds,
              quantity: 1,
              isComped: false,
            },
            {
              kind: "custom",
              name: "น้ำแข็งเปล่า",
              unitPrice: 5,
              quantity: 2,
              isComped: false,
            },
          ],
          discountAmount: 10,
          adjustmentNote: "แยกแก้ 1 จานที่ลืมใส่ไข่ดาว + เพิ่มเครื่องดื่ม",
          completeOrder: true,
        }),
      },
    );
    const staffCloseRes = await putAdminOrder(staffCloseReq, {
      params: Promise.resolve({ id: orderA.id }),
    });
    expect(staffCloseRes.status).toBe(200);
    const closedData = await staffCloseRes.json();
    const closedOrder = closedData.order;

    expect(closedOrder.status).toBe("completed");
    expect(closedOrder.adjustedByName).toBeTruthy();
    expect(closedOrder.adjustedAt).toBeTruthy();
    expect(closedOrder.adjustmentNote).toBe(
      "แยกแก้ 1 จานที่ลืมใส่ไข่ดาว + เพิ่มเครื่องดื่ม",
    );
    expect(closedOrder.lineNotifyAttempts).toBe(orderA.lineNotifyAttempts);
    expect(closedOrder.items).toHaveLength(4);

    const unchangedItem = closedOrder.items.find(
      (i: { itemNameSnapshot: string; specialInstructions: string | null }) =>
        i.itemNameSnapshot === mainItem.name && !i.specialInstructions,
    );
    expect(unchangedItem).toBeDefined();
    expect(unchangedItem.unitPriceSnapshot).toBe(
      firstExistingItem.unitPriceSnapshot,
    );
    expect(unchangedItem.lineTotal).toBe(firstExistingItem.unitPriceSnapshot);

    const splitEditedItem = closedOrder.items.find(
      (i: { specialInstructions: string | null }) =>
        i.specialInstructions === "ไม่ได้เพิ่มไข่ดาว",
    );
    expect(splitEditedItem).toBeDefined();
    expect(splitEditedItem.unitPriceSnapshot).toBe(splitEditedUnitPrice);
    expect(splitEditedItem.lineTotal).toBe(splitEditedUnitPrice);

    const customItem = closedOrder.items.find(
      (i: { itemNameSnapshot: string }) => i.itemNameSnapshot === "น้ำแข็งเปล่า",
    );
    expect(customItem).toBeDefined();
    expect(customItem.unitPriceSnapshot).toBe(5);
    expect(customItem.quantity).toBe(2);
    expect(customItem.lineTotal).toBe(10);

    const expectedSubtotalAfterSplit = Number(
      (
        firstExistingItem.unitPriceSnapshot +
        splitEditedUnitPrice +
        secondExpectedUnitPrice +
        10
      ).toFixed(2),
    );
    const expectedFinalTotal = Number(
      Math.max(0, expectedSubtotalAfterSplit - 10).toFixed(2),
    );
    expect(closedOrder.subtotalAmount).toBe(expectedSubtotalAfterSplit);
    expect(closedOrder.discountAmount).toBe(10);
    expect(closedOrder.totalAmount).toBe(expectedFinalTotal);

    // 2) RBAC on already-completed order: staff gets 403
    const staffRetryRes = await putAdminOrder(
      new NextRequest(`http://localhost:3000/api/admin/orders/${orderA.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          cookie: staffCookie,
        },
        body: JSON.stringify({
          items: [
            {
              kind: "existing",
              orderItemId: unchangedItem.id,
              quantity: 1,
              isComped: false,
            },
          ],
          discountAmount: 0,
          completeOrder: false,
        }),
      }),
      { params: Promise.resolve({ id: orderA.id }) },
    );
    expect(staffRetryRes.status).toBe(403);

    // 3) Owner edits completed orderA retroactively with unitPriceOverride on existing item, then restores it
    const addedMenuOrderItem = closedOrder.items.find(
      (i: { id: string; itemNameSnapshot: string }) =>
        i.itemNameSnapshot === secondItem.name &&
        i.id !== unchangedItem.id &&
        i.id !== splitEditedItem.id,
    );
    expect(addedMenuOrderItem).toBeDefined();

    const bumpedUnitPrice = Number(
      (firstExistingItem.unitPriceSnapshot + 15).toFixed(2),
    );
    const ownerOverrideRes = await putAdminOrder(
      new NextRequest(`http://localhost:3000/api/admin/orders/${orderA.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          items: [
            {
              kind: "existing",
              orderItemId: unchangedItem.id,
              unitPriceOverride: bumpedUnitPrice,
              quantity: 1,
              isComped: false,
              specialInstructions: "เพิ่มพิเศษหน้าร้าน",
            },
            {
              kind: "existing",
              orderItemId: splitEditedItem.id,
              quantity: 1,
              isComped: false,
            },
            {
              kind: "existing",
              orderItemId: addedMenuOrderItem.id,
              quantity: 1,
              isComped: false,
            },
            {
              kind: "existing",
              orderItemId: customItem.id,
              quantity: 2,
              isComped: false,
            },
          ],
          discountAmount: 10,
          adjustmentNote: "ปรับราคาเพิ่มพิเศษย้อนหลัง",
          completeOrder: false,
        }),
      }),
      { params: Promise.resolve({ id: orderA.id }) },
    );
    expect(ownerOverrideRes.status).toBe(200);
    const overriddenOrder = (await ownerOverrideRes.json()).order;
    const bumpedItem = overriddenOrder.items.find(
      (i: { specialInstructions: string | null }) =>
        i.specialInstructions === "เพิ่มพิเศษหน้าร้าน",
    );
    expect(bumpedItem).toBeDefined();
    expect(bumpedItem.unitPriceSnapshot).toBe(bumpedUnitPrice);
    expect(bumpedItem.lineTotal).toBe(bumpedUnitPrice);
    expect(overriddenOrder.subtotalAmount).toBe(
      Number((expectedSubtotalAfterSplit + 15).toFixed(2)),
    );

    // Restore original price via unitPriceOverride for analytics assertions
    const nextSplitItem = overriddenOrder.items.find(
      (i: { specialInstructions: string | null }) =>
        i.specialInstructions === "ไม่ได้เพิ่มไข่ดาว",
    );
    const nextAddedMenu = overriddenOrder.items.find(
      (i: { itemNameSnapshot: string; id: string }) =>
        i.itemNameSnapshot === secondItem.name &&
        i.id !== bumpedItem.id &&
        i.id !== nextSplitItem.id,
    );
    const nextCustomItem = overriddenOrder.items.find(
      (i: { itemNameSnapshot: string }) => i.itemNameSnapshot === "น้ำแข็งเปล่า",
    );
    expect(nextSplitItem).toBeDefined();
    expect(nextAddedMenu).toBeDefined();
    expect(nextCustomItem).toBeDefined();

    const ownerRestoreRes = await putAdminOrder(
      new NextRequest(`http://localhost:3000/api/admin/orders/${orderA.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          items: [
            {
              kind: "existing",
              orderItemId: bumpedItem.id,
              unitPriceOverride: firstExistingItem.unitPriceSnapshot,
              quantity: 1,
              isComped: false,
              specialInstructions: null,
            },
            {
              kind: "existing",
              orderItemId: nextSplitItem.id,
              quantity: 1,
              isComped: false,
            },
            {
              kind: "existing",
              orderItemId: nextAddedMenu.id,
              quantity: 1,
              isComped: false,
            },
            {
              kind: "existing",
              orderItemId: nextCustomItem.id,
              quantity: 2,
              isComped: false,
            },
          ],
          discountAmount: 10,
          adjustmentNote: "แยกแก้ 1 จานที่ลืมใส่ไข่ดาว + เพิ่มเครื่องดื่ม",
          completeOrder: false,
        }),
      }),
      { params: Promise.resolve({ id: orderA.id }) },
    );
    expect(ownerRestoreRes.status).toBe(200);
    const restoredOrder = (await ownerRestoreRes.json()).order;
    expect(restoredOrder.totalAmount).toBe(expectedFinalTotal);

    // 4) Cancel orderB via PATCH and verify PUT on cancelled order returns 400
    const cancelRes = await patchAdminOrder(
      new NextRequest(`http://localhost:3000/api/admin/orders/${orderB.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({ status: "cancelled" }),
      }),
      { params: Promise.resolve({ id: orderB.id }) },
    );
    expect(cancelRes.status).toBe(200);

    const editCancelledRes = await putAdminOrder(
      new NextRequest(`http://localhost:3000/api/admin/orders/${orderB.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          items: [
            {
              kind: "existing",
              orderItemId: orderB.items[0].id,
              quantity: 1,
              isComped: false,
            },
          ],
          discountAmount: 0,
          completeOrder: true,
        }),
      }),
      { params: Promise.resolve({ id: orderB.id }) },
    );
    expect(editCancelledRes.status).toBe(400);

    // Ensure orderC remains pending (active)
    expect(orderC.status).toBe("pending");

    // 5) Analytics endpoint auth, RBAC, and adjustedOrders calculations
    const unauthAnalyticsRes = await getAnalytics(
      new NextRequest("http://localhost:3000/api/admin/analytics?range=today"),
    );
    expect(unauthAnalyticsRes.status).toBe(401);

    const staffAnalyticsRes = await getAnalytics(
      new NextRequest("http://localhost:3000/api/admin/analytics?range=today", {
        headers: { cookie: staffCookie },
      }),
    );
    expect(staffAnalyticsRes.status).toBe(403);

    const ownerAnalyticsRes = await getAnalytics(
      new NextRequest("http://localhost:3000/api/admin/analytics?range=today", {
        headers: { cookie: ownerCookie },
      }),
    );
    expect(ownerAnalyticsRes.status).toBe(200);
    const analytics = await ownerAnalyticsRes.json();

    expect(analytics.range).toBe("today");
    expect(analytics.granularity).toBe("hour");
    expect(analytics.series).toHaveLength(24);
    expect(analytics.summary.completedOrders).toBe(
      baseline.summary.completedOrders + 1,
    );
    expect(analytics.summary.adjustedOrders).toBe(
      baseline.summary.adjustedOrders + 1,
    );
    expect(analytics.summary.completedRevenue).toBeCloseTo(
      baseline.summary.completedRevenue + expectedFinalTotal,
      2,
    );
    expect(analytics.summary.completedDiscount).toBeCloseTo(
      baseline.summary.completedDiscount + 10,
      2,
    );
    expect(analytics.summary.activeOrders).toBe(baseline.summary.activeOrders + 1);
    expect(analytics.summary.cancelledOrders).toBe(
      baseline.summary.cancelledOrders + 1,
    );
    expect(Array.isArray(analytics.topByQuantity)).toBe(true);
    expect(Array.isArray(analytics.topByRevenue)).toBe(true);
    expect(analytics.topByQuantity.length).toBeGreaterThan(0);
    expect(analytics.topByQuantity.length).toBeLessThanOrEqual(10);
    expect(analytics.topByRevenue.length).toBeGreaterThan(0);
    expect(analytics.topByRevenue.length).toBeLessThanOrEqual(10);

    // Custom single-day range
    const todayBkk = getBangkokDateString();
    const customRes = await getAnalytics(
      new NextRequest(
        `http://localhost:3000/api/admin/analytics?range=custom&from=${todayBkk}&to=${todayBkk}`,
        {
          headers: { cookie: ownerCookie },
        },
      ),
    );
    expect(customRes.status).toBe(200);
    const customData = await customRes.json();
    expect(customData.granularity).toBe("hour");
    expect(customData.summary.completedRevenue).toBe(
      analytics.summary.completedRevenue,
    );

    // Invalid custom range returns 400
    const badCustomRes = await getAnalytics(
      new NextRequest(
        "http://localhost:3000/api/admin/analytics?range=custom&from=2026-12-10&to=2026-12-01",
        {
          headers: { cookie: ownerCookie },
        },
      ),
    );
    expect(badCustomRes.status).toBe(400);
  });
});
