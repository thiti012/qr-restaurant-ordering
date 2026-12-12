import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "../db";
import { categories, menuItems } from "../db/schema";
import { POST as loginHandler } from "../src/app/api/auth/login/route";
import { POST as translateHandler } from "../src/app/api/admin/translate/route";
import { POST as createCategoryHandler } from "../src/app/api/admin/categories/route";
import { PATCH as patchCategoryHandler } from "../src/app/api/admin/categories/[id]/route";
import { POST as createMenuItemHandler } from "../src/app/api/admin/menu-items/route";
import { PATCH as patchMenuItemHandler } from "../src/app/api/admin/menu-items/[id]/route";
import {
  ensureEnglishTranslationSchema,
  resetEnsureSchemaCache,
} from "../src/lib/ensure-schema";
import { resetRateLimit } from "../src/lib/rate-limit";
import {
  clearTranslationCache,
  composeOfflineThaiFoodTranslation,
  translateBatchThaiToEnglish,
} from "../src/lib/translate";

async function loginAs(email: string, password: string): Promise<string> {
  const res = await loginHandler(
    new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": `10.5.0.${Math.floor(Math.random() * 200)}`,
      },
      body: JSON.stringify({ email, password }),
    }),
  );
  const cookie = res.headers.get("set-cookie");
  if (!cookie) {
    throw new Error(`Failed login for ${email}`);
  }
  return cookie.split(";")[0];
}

describe("Auto Thai-to-English Translation Engine & APIs", () => {
  const createdCategoryIds: string[] = [];
  const createdMenuItemIds: string[] = [];

  beforeEach(() => {
    clearTranslationCache();
  });

  afterAll(async () => {
    if (createdMenuItemIds.length > 0) {
      await db
        .delete(menuItems)
        .where(inArray(menuItems.id, createdMenuItemIds));
    }
    if (createdCategoryIds.length > 0) {
      await db
        .delete(categories)
        .where(inArray(categories.id, createdCategoryIds));
    }
    resetRateLimit();
    await pool.end();
  });

  it("translates known Thai dishes, drinks, and options directly via culinary dictionary", async () => {
    const res = await translateBatchThaiToEnglish([
      "ขนมจีนน้ำเงี้ยว",
      "ข้าวซอยไก่",
      "ส้มตำไทย",
      "ชาเขียวเย็น",
      "เผ็ดน้อย",
    ]);

    expect(res.providers).toEqual([
      "dictionary",
      "dictionary",
      "dictionary",
      "dictionary",
      "dictionary",
    ]);
    expect(res.translations[0]).toContain("Nam Ngiao");
    expect(res.translations[1]).toContain("Khao Soi");
    expect(res.translations[2]).toContain("Som Tum");
    expect(res.translations[3]).toBe("Iced Thai Green Tea");
    expect(res.translations[4]).toBe("Mild");
  });

  it("passes through ASCII/English and blanks cleanly without invoking network", async () => {
    const mockFetch = vi.fn<typeof fetch>();
    const res = await translateBatchThaiToEnglish(
      ["Coca-Cola", "  ", null],
      { fetchImpl: mockFetch, allowNetwork: true },
    );

    expect(res.translations).toEqual(["Coca-Cola", null, null]);
    expect(res.providers).toEqual(["none", "none", "none"]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("batches unknown Thai texts through Google GTX and caches subsequent hits", async () => {
    const mockFetch = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("translate.googleapis.com");
      return new Response(
        JSON.stringify([
          [
            ["Grilled Herb Pork Skewer\n", "หมูปิ้งสมุนไพร\n", null, null],
            ["Signature Chili Dip", "น้ำจิ้มสูตรเด็ด", null, null],
          ],
        ]),
        { status: 200 },
      );
    });

    const first = await translateBatchThaiToEnglish(
      ["หมูปิ้งสมุนไพร", "น้ำจิ้มสูตรเด็ด"],
      { fetchImpl: mockFetch, allowNetwork: true },
    );
    expect(first.translations).toEqual([
      "Grilled Herb Pork Skewer",
      "Signature Chili Dip",
    ]);
    expect(first.providers).toEqual(["google", "google"]);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const second = await translateBatchThaiToEnglish(
      ["หมูปิ้งสมุนไพร"],
      { fetchImpl: mockFetch, allowNetwork: true },
    );
    expect(second.translations).toEqual(["Grilled Herb Pork Skewer"]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("falls back to single Google requests when batch line count mismatches, and MyMemory when Google fails", async () => {
    const mockFetch = vi.fn<typeof fetch>(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes("translate.googleapis.com")) {
        if (urlStr.includes("%0A")) {
          // Batch joined call: return single combined line to force individual fallback
          return new Response(
            JSON.stringify([[["Unexpected Single Line"]]]),
            { status: 200 },
          );
        }
        if (decodeURIComponent(urlStr).includes("ต้มแซ่บกระดูกอ่อน")) {
          return new Response(
            JSON.stringify([[["Spicy Pork Cartilage Soup"]]]),
            { status: 200 },
          );
        }
        return new Response("error", { status: 500 });
      }

      if (urlStr.includes("mymemory.translated.net")) {
        return new Response(
          JSON.stringify({
            responseStatus: 200,
            responseData: { translatedText: "Crispy Garlic Chicken Skin" },
          }),
          { status: 200 },
        );
      }

      return new Response("not found", { status: 404 });
    });

    const res = await translateBatchThaiToEnglish(
      ["ต้มแซ่บกระดูกอ่อน", "หนังไก่ทอดกรอบกระเทียม"],
      { fetchImpl: mockFetch, allowNetwork: true },
    );

    expect(res.translations).toEqual([
      "Spicy Pork Cartilage Soup",
      "Crispy Garlic Chicken Skin",
    ]);
    expect(res.providers).toEqual(["google", "mymemory"]);
  });

  it("stays resilient offline and composes compound Thai food phrases when possible", async () => {
    expect(composeOfflineThaiFoodTranslation("เพิ่มไข่ต้ม")).toBe(
      "Extra Boiled Egg",
    );

    const failingFetch = vi.fn<typeof fetch>(async () => {
      throw new Error("Network unreachable");
    });

    const res = await translateBatchThaiToEnglish(
      ["เพิ่มไข่ต้ม", "สูตรลับโบราณที่ไม่รู้จัก"],
      { fetchImpl: failingFetch, allowNetwork: true },
    );

    expect(res.translations).toEqual(["Extra Boiled Egg", null]);
    expect(res.providers).toEqual(["fallback", "none"]);
  });

  it("protects POST /api/admin/translate with RBAC (401 / 403 / 200)", async () => {
    const unauthRes = await translateHandler(
      new NextRequest("http://localhost:3000/api/admin/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts: ["ข้าวซอยไก่"] }),
      }),
    );
    expect(unauthRes.status).toBe(401);

    const staffCookie = await loginAs("staff@banrao.th", "Staff1234!");
    const forbiddenRes = await translateHandler(
      new NextRequest("http://localhost:3000/api/admin/translate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: staffCookie,
        },
        body: JSON.stringify({ texts: ["ข้าวซอยไก่"] }),
      }),
    );
    expect(forbiddenRes.status).toBe(403);

    const ownerCookie = await loginAs("owner@banrao.th", "Admin1234!");
    const okRes = await translateHandler(
      new NextRequest("http://localhost:3000/api/admin/translate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({ texts: ["ข้าวซอยไก่", "เผ็ดน้อย", ""] }),
      }),
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.translations[0]).toContain("Khao Soi Gai");
    expect(body.translations[1]).toBe("Mild");
    expect(body.translations[2]).toBeNull();
    expect(body.providers).toEqual(["dictionary", "dictionary", "none"]);
  });

  it("auto-fills missing English fields on category & menu item save without overwriting custom English", async () => {
    const ownerCookie = await loginAs("owner@banrao.th", "Admin1234!");

    // 1. Category without nameEn -> auto-fills "Desserts"
    const catAutoRes = await createCategoryHandler(
      new NextRequest("http://localhost:3000/api/admin/categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          name: "ของหวาน",
          sortOrder: 98,
        }),
      }),
    );
    expect(catAutoRes.status).toBe(201);
    const catAutoBody = await catAutoRes.json();
    createdCategoryIds.push(catAutoBody.category.id);
    expect(catAutoBody.category.nameEn).toBe("Desserts");

    // 2. Category PATCH changing only isActive keeps existing English intact
    const catPatchRes = await patchCategoryHandler(
      new NextRequest(
        `http://localhost:3000/api/admin/categories/${catAutoBody.category.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            cookie: ownerCookie,
          },
          body: JSON.stringify({ isActive: false }),
        },
      ),
      { params: Promise.resolve({ id: catAutoBody.category.id }) },
    );
    expect(catPatchRes.status).toBe(200);
    const catPatchBody = await catPatchRes.json();
    expect(catPatchBody.category.nameEn).toBe("Desserts");

    // 3. Category with explicit custom nameEn preserves it
    const catCustomRes = await createCategoryHandler(
      new NextRequest("http://localhost:3000/api/admin/categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          name: "ของหวาน",
          nameEn: "My Custom Sweet",
          sortOrder: 99,
        }),
      }),
    );
    expect(catCustomRes.status).toBe(201);
    const catCustomBody = await catCustomRes.json();
    createdCategoryIds.push(catCustomBody.category.id);
    expect(catCustomBody.category.nameEn).toBe("My Custom Sweet");

    // 4. Menu item without English auto-fills dish, option group, and option values
    const itemAutoRes = await createMenuItemHandler(
      new NextRequest("http://localhost:3000/api/admin/menu-items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          categoryId: catAutoBody.category.id,
          name: "ข้าวซอยไก่",
          basePrice: 85,
          sortOrder: 1,
          isAvailable: true,
          options: [
            {
              name: "ระดับความเผ็ด",
              optionType: "spice",
              selectionType: "single",
              isRequired: true,
              minSelect: 1,
              maxSelect: 1,
              values: [
                {
                  name: "เผ็ดน้อย",
                  priceDelta: 0,
                  isDefault: true,
                  isAvailable: true,
                },
              ],
            },
          ],
        }),
      }),
    );
    expect(itemAutoRes.status).toBe(201);
    const itemAutoBody = await itemAutoRes.json();
    createdMenuItemIds.push(itemAutoBody.item.id);
    expect(itemAutoBody.item.nameEn).toContain("Khao Soi Gai");
    expect(itemAutoBody.item.options[0].nameEn).toBe("Spice Level");
    expect(itemAutoBody.item.options[0].values[0].nameEn).toBe("Mild");

    // 5. Menu item with explicit custom English preserves custom value
    const itemCustomRes = await createMenuItemHandler(
      new NextRequest("http://localhost:3000/api/admin/menu-items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: ownerCookie,
        },
        body: JSON.stringify({
          categoryId: catAutoBody.category.id,
          name: "ข้าวซอยไก่",
          nameEn: "Chef Special Khao Soi",
          basePrice: 95,
          sortOrder: 2,
          isAvailable: true,
          options: [],
        }),
      }),
    );
    expect(itemCustomRes.status).toBe(201);
    const itemCustomBody = await itemCustomRes.json();
    createdMenuItemIds.push(itemCustomBody.item.id);
    expect(itemCustomBody.item.nameEn).toBe("Chef Special Khao Soi");

    // 6. Menu item PATCH clearing nameEn re-translates the updated Thai dish name
    const itemPatchRes = await patchMenuItemHandler(
      new NextRequest(
        `http://localhost:3000/api/admin/menu-items/${itemCustomBody.item.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            cookie: ownerCookie,
          },
          body: JSON.stringify({
            name: "ส้มตำไทย",
            nameEn: null,
          }),
        },
      ),
      { params: Promise.resolve({ id: itemCustomBody.item.id }) },
    );
    expect(itemPatchRes.status).toBe(200);
    const itemPatchBody = await itemPatchRes.json();
    expect(itemPatchBody.item.nameEn).toContain("Som Tum Thai");
  });

  it("ensures English translation DB schema idempotently across cache resets", async () => {
    resetEnsureSchemaCache();
    const first = await ensureEnglishTranslationSchema();
    expect(first).toBe(true);

    resetEnsureSchemaCache();
    const second = await ensureEnglishTranslationSchema();
    expect(second).toBe(true);
  });
});
