import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { invalidatePublicMenuCache } from "@/lib/cache";
import { encryptSecret } from "@/lib/crypto";
import { db, restaurants, restaurantSettings } from "@/lib/db";
import { ensureEnglishTranslationSchema } from "@/lib/ensure-schema";
import { translateBatchThaiToEnglish } from "@/lib/translate";
import { settingsUpdateSchema } from "@/lib/validators/admin";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

async function loadSettingsPayload(restaurantId: string) {
  await ensureEnglishTranslationSchema();
  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1);

  if (!restaurant) return null;

  let [settings] = await db
    .select()
    .from(restaurantSettings)
    .where(eq(restaurantSettings.restaurantId, restaurantId))
    .limit(1);

  if (!settings) {
    [settings] = await db
      .insert(restaurantSettings)
      .values({
        restaurantId,
        lineEnabled: false,
        ttsEnabledDefault: true,
        currencySymbol: "฿",
        qrBaseUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        defaultTablesCount: 10,
      })
      .returning();
  }

  return {
    restaurant: {
      id: restaurant.id,
      slug: restaurant.slug,
      name: restaurant.name,
      nameEn: restaurant.nameEn,
      description: restaurant.description,
      descriptionEn: restaurant.descriptionEn,
      logoUrl: restaurant.logoUrl,
      phone: restaurant.phone,
      address: restaurant.address,
      addressEn: restaurant.addressEn,
    },
    settings: {
      lineEnabled: settings.lineEnabled,
      lineTargetId: settings.lineTargetId ?? "",
      hasLineToken: Boolean(
        settings.lineChannelAccessTokenEncrypted ||
          process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim(),
      ),
      hasSavedDbLineToken: Boolean(settings.lineChannelAccessTokenEncrypted),
      ttsEnabledDefault: settings.ttsEnabledDefault,
      currencySymbol: settings.currencySymbol,
      qrBaseUrl:
        settings.qrBaseUrl ??
        process.env.NEXT_PUBLIC_APP_URL ??
        "http://localhost:3000",
      defaultTablesCount: settings.defaultTablesCount,
      updatedAt: settings.updatedAt.toISOString(),
    },
  };
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request, ["owner", "manager"]);
  if (!auth.ok) return auth.response;

  const payload = await loadSettingsPayload(auth.admin.restaurant.id);
  if (!payload) {
    return NextResponse.json(
      { error: "ไม่พบข้อมูลร้านอาหาร" },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }
  return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(request, ["owner"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "รูปแบบข้อมูลไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  const parsed = settingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลตั้งค่าไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  await ensureEnglishTranslationSchema();
  const restaurantId = auth.admin.restaurant.id;
  const data = parsed.data;

  const [existingRestaurant] = await db
    .select({
      nameEn: restaurants.nameEn,
      descriptionEn: restaurants.descriptionEn,
      addressEn: restaurants.addressEn,
    })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1);

  if (!existingRestaurant) {
    return NextResponse.json(
      { error: "ไม่พบข้อมูลร้านอาหาร" },
      { status: 404 },
    );
  }

  const textsToTranslate: string[] = [];
  let nameSlot = -1;
  let descSlot = -1;
  let addressSlot = -1;

  const shouldTranslateName =
    Boolean(data.name.trim()) &&
    (data.nameEn === null ||
      data.nameEn === "" ||
      (data.nameEn === undefined && !existingRestaurant.nameEn?.trim()));

  if (shouldTranslateName) {
    nameSlot = textsToTranslate.length;
    textsToTranslate.push(data.name.trim());
  }

  const shouldTranslateDesc =
    Boolean(data.description?.trim()) &&
    (data.descriptionEn === null ||
      data.descriptionEn === "" ||
      (data.descriptionEn === undefined &&
        !existingRestaurant.descriptionEn?.trim()));

  if (shouldTranslateDesc && data.description) {
    descSlot = textsToTranslate.length;
    textsToTranslate.push(data.description.trim());
  }

  const shouldTranslateAddress =
    Boolean(data.address?.trim()) &&
    (data.addressEn === null ||
      data.addressEn === "" ||
      (data.addressEn === undefined && !existingRestaurant.addressEn?.trim()));

  if (shouldTranslateAddress && data.address) {
    addressSlot = textsToTranslate.length;
    textsToTranslate.push(data.address.trim());
  }

  let translations: Array<string | null> = [];
  if (textsToTranslate.length > 0) {
    try {
      const res = await translateBatchThaiToEnglish(textsToTranslate);
      translations = res.translations;
    } catch {
      translations = [];
    }
  }

  const resolvedNameEn =
    nameSlot >= 0
      ? translations[nameSlot] || data.nameEn?.trim() || null
      : data.nameEn !== undefined
        ? data.nameEn?.trim() || null
        : undefined;

  const resolvedDescriptionEn =
    descSlot >= 0
      ? translations[descSlot] || data.descriptionEn?.trim() || null
      : data.descriptionEn !== undefined
        ? data.descriptionEn?.trim() || null
        : undefined;

  const resolvedAddressEn =
    addressSlot >= 0
      ? translations[addressSlot] || data.addressEn?.trim() || null
      : data.addressEn !== undefined
        ? data.addressEn?.trim() || null
        : undefined;

  await db.transaction(async (tx) => {
    await tx
      .update(restaurants)
      .set({
        name: data.name,
        ...(resolvedNameEn !== undefined ? { nameEn: resolvedNameEn } : {}),
        description: data.description?.trim() || null,
        ...(resolvedDescriptionEn !== undefined
          ? { descriptionEn: resolvedDescriptionEn }
          : {}),
        logoUrl: data.logoUrl || null,
        phone: data.phone ?? null,
        address: data.address?.trim() || null,
        ...(resolvedAddressEn !== undefined
          ? { addressEn: resolvedAddressEn }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(restaurants.id, restaurantId));

    const [existingSettings] = await tx
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.restaurantId, restaurantId))
      .limit(1);

    let nextEncryptedToken =
      existingSettings?.lineChannelAccessTokenEncrypted ?? null;
    if (data.clearLineToken) {
      nextEncryptedToken = null;
    } else if (
      data.lineChannelAccessToken &&
      data.lineChannelAccessToken.trim().length > 0
    ) {
      nextEncryptedToken = encryptSecret(data.lineChannelAccessToken.trim());
    }

    const cleanedBaseUrl = data.qrBaseUrl
      ? data.qrBaseUrl.replace(/\/+$/, "")
      : null;

    if (existingSettings) {
      await tx
        .update(restaurantSettings)
        .set({
          lineEnabled: data.lineEnabled,
          lineTargetId: data.lineTargetId?.trim() || null,
          lineChannelAccessTokenEncrypted: nextEncryptedToken,
          ttsEnabledDefault: data.ttsEnabledDefault,
          currencySymbol: data.currencySymbol,
          qrBaseUrl: cleanedBaseUrl,
          defaultTablesCount: data.defaultTablesCount,
          updatedAt: new Date(),
        })
        .where(eq(restaurantSettings.restaurantId, restaurantId));
    } else {
      await tx.insert(restaurantSettings).values({
        restaurantId,
        lineEnabled: data.lineEnabled,
        lineTargetId: data.lineTargetId?.trim() || null,
        lineChannelAccessTokenEncrypted: nextEncryptedToken,
        ttsEnabledDefault: data.ttsEnabledDefault,
        currencySymbol: data.currencySymbol,
        qrBaseUrl: cleanedBaseUrl,
        defaultTablesCount: data.defaultTablesCount,
      });
    }
  });

  invalidatePublicMenuCache(auth.admin.restaurant.slug, {
    includeDefaultSlug: true,
  });

  const payload = await loadSettingsPayload(restaurantId);
  return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
}
