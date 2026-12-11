import fs from "node:fs/promises";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "../db";
import { categories, menuItems, orders } from "../db/schema";
import { POST as loginHandler } from "../src/app/api/auth/login/route";
import { GET as meHandler } from "../src/app/api/auth/me/route";
import {
  GET as getCategories,
  POST as postCategory,
} from "../src/app/api/admin/categories/route";
import { DELETE as deleteCategory } from "../src/app/api/admin/categories/[id]/route";
import { POST as postMenuItem } from "../src/app/api/admin/menu-items/route";
import {
  DELETE as deleteMenuItem,
  PATCH as patchMenuItem,
} from "../src/app/api/admin/menu-items/[id]/route";
import { POST as uploadHandler } from "../src/app/api/admin/upload/route";
import { GET as serveUploadHandler } from "../src/app/api/uploads/[...path]/route";
import { GET as getAdminOrders } from "../src/app/api/admin/orders/route";
import { PATCH as patchOrderStatus } from "../src/app/api/admin/orders/[id]/route";
import { POST as postPublicOrder } from "../src/app/api/public/[slug]/orders/route";
import { getPublicMenuBySlug } from "../src/lib/menu-queries";
import { resetRateLimit } from "../src/lib/rate-limit";
import { getLocalUploadsDir } from "../src/lib/storage";

async function loginAs(email: string, password: string): Promise<string> {
  const req = new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `10.1.0.${Math.floor(Math.random() * 200)}`,
    },
    body: JSON.stringify({ email, password }),
  });
  const res = await loginHandler(req);
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  return setCookie!.split(";")[0];
}

describe("Phase 5: Admin Auth, RBAC, Menu CRUD, Upload, and Order Management", () => {
  let createdCategoryId: string | null = null;
  let createdItemId: string | null = null;
  let createdOrderId: string | null = null;
  let uploadedFilename: string | null = null;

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
    if (uploadedFilename) {
      await fs
        .rm(path.join(getLocalUploadsDir(), uploadedFilename), { force: true })
        .catch(() => {});
    }
    resetRateLimit();
    await pool.end();
  });

  it("blocks unauthenticated admin API access and enforces RBAC", async () => {
    const unauthReq = new NextRequest("http://localhost:3000/api/admin/categories");
    const unauthRes = await getCategories(unauthReq);
    expect(unauthRes.status).toBe(401);

    const staffCookie = await loginAs("staff@banrao.th", "Staff1234!");
    const meReq = new NextRequest("http://localhost:3000/api/auth/me", {
      headers: { cookie: staffCookie },
    });
    const meRes = await meHandler(meReq);
    expect(meRes.status).toBe(200);
    const meData = await meRes.json();
    expect(meData.user.role).toBe("staff");

    // Staff cannot create categories (403)
    const staffCatReq = new NextRequest(
      "http://localhost:3000/api/admin/categories",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: staffCookie,
        },
        body: JSON.stringify({ name: "ห้ามสร้าง", sortOrder: 10 }),
      },
    );
    const staffCatRes = await postCategory(staffCatReq);
    expect(staffCatRes.status).toBe(403);
  });

  it("supports owner CRUD for categories, menu items with options, and availability toggles", async () => {
    const ownerCookie = await loginAs("owner@banrao.th", "Admin1234!");

    // 1. Create category
    const catRes = await postCategory(
      new NextRequest("http://localhost:3000/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({
          name: "หมวดทดสอบ Phase5",
          description: "ทดสอบ",
          sortOrder: 50,
          isActive: true,
        }),
      }),
    );
    expect(catRes.status).toBe(201);
    const catData = await catRes.json();
    createdCategoryId = catData.category.id;

    // 2. Create menu item with options
    const itemRes = await postMenuItem(
      new NextRequest("http://localhost:3000/api/admin/menu-items", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({
          categoryId: createdCategoryId,
          name: "เมนูทดสอบ Phase5",
          description: "รสเด็ด",
          basePrice: 75,
          isAvailable: true,
          sortOrder: 1,
          options: [
            {
              name: "ระดับความเผ็ด",
              optionType: "spice",
              selectionType: "single",
              isRequired: true,
              minSelect: 1,
              maxSelect: 1,
              sortOrder: 1,
              values: [
                { name: "เผ็ดน้อย", priceDelta: 0, isDefault: true, isAvailable: true, sortOrder: 1 },
                { name: "เผ็ดมาก", priceDelta: 5, isDefault: false, isAvailable: true, sortOrder: 2 },
              ],
            },
          ],
        }),
      }),
    );
    expect(itemRes.status).toBe(201);
    const itemData = await itemRes.json();
    createdItemId = itemData.item.id;
    expect(itemData.item.options).toHaveLength(1);

    // 3. Cannot delete category while menu item exists (409)
    const blockedDelCat = await deleteCategory(
      new NextRequest(
        `http://localhost:3000/api/admin/categories/${createdCategoryId}`,
        { method: "DELETE", headers: { cookie: ownerCookie } },
      ),
      { params: Promise.resolve({ id: createdCategoryId! }) },
    );
    expect(blockedDelCat.status).toBe(409);

    // 4. Toggle availability & edit price
    const patchRes = await patchMenuItem(
      new NextRequest(
        `http://localhost:3000/api/admin/menu-items/${createdItemId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", cookie: ownerCookie },
          body: JSON.stringify({ isAvailable: false, basePrice: 80 }),
        },
      ),
      { params: Promise.resolve({ id: createdItemId! }) },
    );
    expect(patchRes.status).toBe(200);
    const patchData = await patchRes.json();
    expect(patchData.item.isAvailable).toBe(false);
    expect(patchData.item.basePrice).toBe(80);

    // 5. Delete menu item then delete category cleanly
    const delItemRes = await deleteMenuItem(
      new NextRequest(
        `http://localhost:3000/api/admin/menu-items/${createdItemId}`,
        { method: "DELETE", headers: { cookie: ownerCookie } },
      ),
      { params: Promise.resolve({ id: createdItemId! }) },
    );
    expect(delItemRes.status).toBe(200);
    createdItemId = null;

    const delCatRes = await deleteCategory(
      new NextRequest(
        `http://localhost:3000/api/admin/categories/${createdCategoryId}`,
        { method: "DELETE", headers: { cookie: ownerCookie } },
      ),
      { params: Promise.resolve({ id: createdCategoryId! }) },
    );
    expect(delCatRes.status).toBe(200);
    createdCategoryId = null;
  });

  it("validates image uploads and serves valid local uploaded images", async () => {
    const ownerCookie = await loginAs("owner@banrao.th", "Admin1234!");

    // Reject non-image text file
    const badForm = new FormData();
    badForm.append(
      "file",
      new File(["hello"], "evil.txt", { type: "text/plain" }),
    );
    const badRes = await uploadHandler(
      new NextRequest("http://localhost:3000/api/admin/upload", {
        method: "POST",
        headers: { cookie: ownerCookie },
        body: badForm,
      }),
    );
    expect(badRes.status).toBe(400);

    // Valid PNG magic header bytes
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const goodForm = new FormData();
    goodForm.append("file", new File([pngBytes], "dish.png", { type: "image/png" }));
    const goodRes = await uploadHandler(
      new NextRequest("http://localhost:3000/api/admin/upload", {
        method: "POST",
        headers: { cookie: ownerCookie },
        body: goodForm,
      }),
    );
    expect(goodRes.status).toBe(201);
    const uploadData = await goodRes.json();
    expect(uploadData.url).toMatch(/^\/api\/uploads\/menu-.*\.png$/);
    uploadedFilename = uploadData.url.split("/").pop() ?? null;

    // Serve uploaded file and block path traversal
    const serveRes = await serveUploadHandler(
      new NextRequest(`http://localhost:3000${uploadData.url}`),
      { params: Promise.resolve({ path: [uploadedFilename!] }) },
    );
    expect(serveRes.status).toBe(200);
    expect(serveRes.headers.get("content-type")).toBe("image/png");

    const traversalRes = await serveUploadHandler(
      new NextRequest("http://localhost:3000/api/uploads/..secret"),
      { params: Promise.resolve({ path: ["..secret"] }) },
    );
    expect(traversalRes.status).toBe(400);
  });

  it("lists, searches, and updates order statuses for staff and owner", async () => {
    const slug = "khnomjeen-banrao";
    const menu = await getPublicMenuBySlug(slug);
    const simpleItem = menu!.items.find((i) => i.options.length === 0)!;

    const createRes = await postPublicOrder(
      new NextRequest(`http://localhost:3000/api/public/${slug}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.2.0.1" },
        body: JSON.stringify({
          idempotencyKey: `admin-test-${Date.now()}`,
          tableNumber: "T88",
          customerName: "คุณทดสอบแอดมิน",
          items: [{ menuItemId: simpleItem.id, quantity: 1, optionValueIds: [] }],
        }),
      }),
      { params: Promise.resolve({ slug }) },
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    createdOrderId = created.order.id;

    const staffCookie = await loginAs("staff@banrao.th", "Staff1234!");
    const listRes = await getAdminOrders(
      new NextRequest(
        "http://localhost:3000/api/admin/orders?search=T88&date=today",
        { headers: { cookie: staffCookie } },
      ),
    );
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expect(listData.orders.some((o: { id: string }) => o.id === createdOrderId)).toBe(
      true,
    );

    const statusRes = await patchOrderStatus(
      new NextRequest(
        `http://localhost:3000/api/admin/orders/${createdOrderId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", cookie: staffCookie },
          body: JSON.stringify({ status: "preparing" }),
        },
      ),
      { params: Promise.resolve({ id: createdOrderId! }) },
    );
    expect(statusRes.status).toBe(200);
    const statusData = await statusRes.json();
    expect(statusData.order.status).toBe("preparing");
  });
});
