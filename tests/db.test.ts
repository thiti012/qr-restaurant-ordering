import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, pool } from "../db";
import {
  categories,
  menuItems,
  menuOptions,
  menuOptionValues,
  restaurants,
  restaurantSettings,
  users,
} from "../db/schema";

describe("database schema & seed verification", () => {
  afterAll(async () => {
    await pool.end();
  });

  it("has all 10 required tables in PostgreSQL", async () => {
    const result = await pool.query<{ table_name: string }>(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);
    const tableNames = result.rows.map((r) => r.table_name);
    const expected = [
      "categories",
      "menu_items",
      "menu_option_values",
      "menu_options",
      "order_item_options",
      "order_items",
      "orders",
      "restaurant_settings",
      "restaurants",
      "users",
    ];
    for (const table of expected) {
      expect(tableNames).toContain(table);
    }
  });

  it("contains seeded Thai restaurant, users, categories, menu items, and options", async () => {
    const [restaurant] = await db
      .select()
      .from(restaurants)
      .where(eq(restaurants.slug, "khnomjeen-banrao"));
    expect(restaurant).toBeDefined();
    expect(restaurant.name).toBe("ร้านขนมจีนบ้านเรา");

    const [settings] = await db
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.restaurantId, restaurant.id));
    expect(settings).toBeDefined();
    expect(settings.currencySymbol).toBe("฿");

    const dbUsers = await db
      .select()
      .from(users)
      .where(eq(users.restaurantId, restaurant.id));
    expect(dbUsers.length).toBeGreaterThanOrEqual(2);

    const dbCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.restaurantId, restaurant.id));
    expect(dbCategories.map((c) => c.name)).toContain("ขนมจีน");

    const dbItems = await db
      .select()
      .from(menuItems)
      .where(eq(menuItems.restaurantId, restaurant.id));
    expect(dbItems.length).toBeGreaterThanOrEqual(10);

    const namNgiao = dbItems.find((i) => i.name === "ขนมจีนน้ำเงี้ยว");
    expect(namNgiao).toBeDefined();

    const opts = await db
      .select()
      .from(menuOptions)
      .where(eq(menuOptions.menuItemId, namNgiao!.id));
    expect(opts.map((o) => o.optionType)).toEqual(
      expect.arrayContaining(["protein", "spice", "addon"]),
    );

    const spiceOpt = opts.find((o) => o.optionType === "spice");
    const spiceVals = await db
      .select()
      .from(menuOptionValues)
      .where(eq(menuOptionValues.optionId, spiceOpt!.id));
    expect(spiceVals.map((v) => v.name)).toEqual(
      expect.arrayContaining(["ไม่เผ็ด", "เผ็ดน้อย", "เผ็ดกลาง", "เผ็ดมาก"]),
    );
  });
});
