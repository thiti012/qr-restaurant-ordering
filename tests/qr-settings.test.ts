import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "../db";
import { restaurants, restaurantSettings } from "../db/schema";
import { POST as loginHandler } from "../src/app/api/auth/login/route";
import {
  GET as getSettings,
  PUT as putSettings,
} from "../src/app/api/admin/settings/route";
import { GET as getQr } from "../src/app/api/admin/qr/route";
import { decryptSecret } from "../src/lib/crypto";
import { resetRateLimit } from "../src/lib/rate-limit";

async function loginAsOwner(): Promise<string> {
  const res = await loginHandler(
    new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": `10.4.0.${Math.floor(Math.random() * 200)}`,
      },
      body: JSON.stringify({
        email: "owner@banrao.th",
        password: "Admin1234!",
      }),
    }),
  );
  return res.headers.get("set-cookie")!.split(";")[0];
}

describe("Phase 7: Restaurant Settings and QR Code Generator", () => {
  let originalRestaurant: typeof restaurants.$inferSelect | null = null;
  let originalSettings: typeof restaurantSettings.$inferSelect | null = null;

  afterAll(async () => {
    if (originalRestaurant) {
      await db
        .update(restaurants)
        .set({
          name: originalRestaurant.name,
          description: originalRestaurant.description,
          phone: originalRestaurant.phone,
          address: originalRestaurant.address,
        })
        .where(eq(restaurants.id, originalRestaurant.id));
    }
    if (originalSettings) {
      await db
        .update(restaurantSettings)
        .set({
          lineEnabled: originalSettings.lineEnabled,
          lineTargetId: originalSettings.lineTargetId,
          lineChannelAccessTokenEncrypted:
            originalSettings.lineChannelAccessTokenEncrypted,
          qrBaseUrl: originalSettings.qrBaseUrl,
          defaultTablesCount: originalSettings.defaultTablesCount,
        })
        .where(eq(restaurantSettings.id, originalSettings.id));
    }
    resetRateLimit();
    await pool.end();
  });

  it("encrypts saved LINE token in DB and masks token in GET response", async () => {
    const [rest] = await db
      .select()
      .from(restaurants)
      .where(eq(restaurants.slug, "khnomjeen-banrao"));
    originalRestaurant = rest;
    const [sett] = await db
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.restaurantId, rest.id));
    originalSettings = sett;

    const cookie = await loginAsOwner();

    const secretToken = "SUPER_SECRET_LINE_TOKEN_987654";
    const putRes = await putSettings(
      new NextRequest("http://localhost:3000/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          name: rest.name,
          description: rest.description,
          phone: rest.phone,
          address: rest.address,
          lineEnabled: true,
          lineTargetId: "U_OWNER_LINE_ID",
          lineChannelAccessToken: secretToken,
          ttsEnabledDefault: true,
          currencySymbol: "฿",
          qrBaseUrl: "https://banrao.example.com",
          defaultTablesCount: 12,
        }),
      }),
    );
    expect(putRes.status).toBe(200);
    const putData = await putRes.json();
    expect(putData.settings.hasLineToken).toBe(true);
    expect(JSON.stringify(putData)).not.toContain(secretToken);

    const getRes = await getSettings(
      new NextRequest("http://localhost:3000/api/admin/settings", {
        headers: { cookie },
      }),
    );
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.settings.hasSavedDbLineToken).toBe(true);
    expect(JSON.stringify(getData)).not.toContain(secretToken);

    const [dbSett] = await db
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.restaurantId, rest.id));
    expect(dbSett.lineChannelAccessTokenEncrypted).toBeTruthy();
    expect(dbSett.lineChannelAccessTokenEncrypted).not.toContain(secretToken);
    expect(decryptSecret(dbSett.lineChannelAccessTokenEncrypted!)).toBe(
      secretToken,
    );
  });

  it("generates SVG and PNG QR codes encoding table URL", async () => {
    const cookie = await loginAsOwner();

    const svgRes = await getQr(
      new NextRequest("http://localhost:3000/api/admin/qr?table=5&format=svg", {
        headers: { cookie },
      }),
    );
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers.get("content-type")).toContain("image/svg+xml");
    expect(svgRes.headers.get("x-qr-target-url")).toContain(
      "/r/khnomjeen-banrao?table=5",
    );
    const svgText = await svgRes.text();
    expect(svgText).toContain("<svg");

    const pngRes = await getQr(
      new NextRequest("http://localhost:3000/api/admin/qr?table=5&format=png", {
        headers: { cookie },
      }),
    );
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers.get("content-type")).toBe("image/png");
    const buf = Buffer.from(await pngRes.arrayBuffer());
    expect(buf[0]).toBe(0x89);
    expect(buf[1]).toBe(0x50);
  });
});
