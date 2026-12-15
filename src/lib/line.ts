import { eq } from "drizzle-orm";
import { db } from "../../db";
import { orders, restaurantSettings } from "../../db/schema";
import { decryptSecret } from "./crypto";
import { getOrderDetailById } from "./order-queries";
import type { OrderDTO } from "./order-types";
import { formatBaht } from "./pricing";
import { formatThaiDateTime } from "./time";

export interface LinePushResult {
  status: "sent" | "failed" | "skipped";
  error: string | null;
}

export function formatLineOrderMessage(order: OrderDTO): string {
  const symbol = order.currencySymbol ?? "฿";
  const lines: string[] = [
    `🍜 ออเดอร์ใหม่ #${order.orderNumber}`,
    order.restaurantName ? `ร้าน: ${order.restaurantName}` : "",
    order.tableNumber ? `โต๊ะ: ${order.tableNumber}` : "ประเภท: สั่งกลับบ้าน / ไม่ระบุโต๊ะ",
    order.customerName ? `ลูกค้า: ${order.customerName}` : "",
    `เวลาสั่ง: ${formatThaiDateTime(order.createdAt)}`,
    "----------------------",
  ].filter(Boolean);

  for (const item of order.items) {
    lines.push(
      `• ${item.itemNameSnapshot} x${item.quantity} (${formatBaht(item.lineTotal, symbol)})`,
    );

    const sizes = item.options.filter((o) => o.optionTypeSnapshot === "size");
    const proteins = item.options.filter(
      (o) => o.optionTypeSnapshot === "protein",
    );
    const spices = item.options.filter((o) => o.optionTypeSnapshot === "spice");
    const addons = item.options.filter(
      (o) => o.optionTypeSnapshot === "addon" || o.optionTypeSnapshot === "custom",
    );

    if (sizes.length > 0) {
      lines.push(
        `  - ขนาด: ${sizes
          .map((s) =>
            s.priceDeltaSnapshot > 0
              ? `${s.valueNameSnapshot} (+${formatBaht(s.priceDeltaSnapshot, symbol)})`
              : s.valueNameSnapshot,
          )
          .join(", ")}`,
      );
    }

    if (proteins.length > 0) {
      lines.push(
        `  - เนื้อสัตว์: ${proteins
          .map((p) =>
            p.priceDeltaSnapshot > 0
              ? `${p.valueNameSnapshot} (+${formatBaht(p.priceDeltaSnapshot, symbol)})`
              : p.valueNameSnapshot,
          )
          .join(", ")}`,
      );
    }

    if (spices.length > 0) {
      lines.push(
        `  - ระดับความเผ็ด: ${spices.map((s) => s.valueNameSnapshot).join(", ")}`,
      );
    }

    if (addons.length > 0) {
      lines.push(
        `  - เพิ่มเติม: ${addons
          .map((a) =>
            a.priceDeltaSnapshot > 0
              ? `${a.valueNameSnapshot} (+${formatBaht(a.priceDeltaSnapshot, symbol)})`
              : a.valueNameSnapshot,
          )
          .join(", ")}`,
      );
    }

    if (item.specialInstructions) {
      lines.push(`  - คำขอพิเศษ: ${item.specialInstructions}`);
    }
  }

  lines.push("----------------------");
  if (order.customerNote) {
    lines.push(`หมายเหตุออเดอร์: ${order.customerNote}`);
  }
  lines.push(`ยอดรวมทั้งหมด: ${formatBaht(order.totalAmount, symbol)}`);

  return lines.join("\n");
}

async function resolveLineCredentials(restaurantId: string): Promise<{
  enabled: boolean;
  targetId: string | null;
  channelAccessToken: string | null;
}> {
  const [settings] = await db
    .select()
    .from(restaurantSettings)
    .where(eq(restaurantSettings.restaurantId, restaurantId))
    .limit(1);

  const enabled = Boolean(settings?.lineEnabled);
  const targetId =
    settings?.lineTargetId?.trim() ||
    process.env.LINE_TARGET_ID?.trim() ||
    null;

  let token: string | null = null;
  if (settings?.lineChannelAccessTokenEncrypted) {
    try {
      token = decryptSecret(settings.lineChannelAccessTokenEncrypted);
    } catch {
      token = null;
    }
  }
  if (!token && process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim()) {
    token = process.env.LINE_CHANNEL_ACCESS_TOKEN.trim();
  }

  return {
    enabled,
    targetId,
    channelAccessToken: token,
  };
}

export async function pushLineTextMessage(
  targetId: string,
  channelAccessToken: string,
  text: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; error: string | null }> {
  if (process.env.LINE_DRY_RUN === "true") {
    return { ok: true, error: null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetchImpl("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${channelAccessToken}`,
      },
      body: JSON.stringify({
        to: targetId,
        messages: [{ type: "text", text }],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        ok: false,
        error: `LINE API HTTP ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`,
      };
    }

    return { ok: true, error: null };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown LINE request error";
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendOrderLineNotification(
  orderId: string,
  fetchImpl: typeof fetch = fetch,
  preloadedOrder?: OrderDTO,
): Promise<LinePushResult> {
  const order =
    preloadedOrder && preloadedOrder.id === orderId
      ? preloadedOrder
      : await getOrderDetailById(orderId);
  if (!order) {
    return { status: "failed", error: "Order not found" };
  }

  const creds = await resolveLineCredentials(order.restaurantId);
  if (!creds.enabled || !creds.targetId || !creds.channelAccessToken) {
    await db
      .update(orders)
      .set({
        lineNotifyStatus: "skipped",
        lineNotifyError: null,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));
    return { status: "skipped", error: null };
  }

  const message = formatLineOrderMessage(order);
  const attempts = order.lineNotifyAttempts + 1;
  const res = await pushLineTextMessage(
    creds.targetId,
    creds.channelAccessToken,
    message,
    fetchImpl,
  );

  if (res.ok) {
    const now = new Date();
    await db
      .update(orders)
      .set({
        lineNotifyStatus: "sent",
        lineNotifyError: null,
        lineNotifyAttempts: attempts,
        lineNotifiedAt: now,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));
    return { status: "sent", error: null };
  }

  await db
    .update(orders)
    .set({
      lineNotifyStatus: "failed",
      lineNotifyError: res.error,
      lineNotifyAttempts: attempts,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, order.id));

  return { status: "failed", error: res.error };
}

export async function sendTestLineMessage(
  restaurantId: string,
  restaurantName: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; error: string | null }> {
  const creds = await resolveLineCredentials(restaurantId);
  if (!creds.targetId || !creds.channelAccessToken) {
    return {
      ok: false,
      error: "กรุณาระบุ LINE Target ID และ Channel Access Token ก่อนทดสอบส่ง",
    };
  }

  const text = `✅ ทดสอบการแจ้งเตือน LINE Messaging API\nร้าน: ${restaurantName}\nเวลา: ${formatThaiDateTime(new Date())}\nระบบพร้อมรับแจ้งเตือนออเดอร์ใหม่แล้ว`;
  return pushLineTextMessage(
    creds.targetId,
    creds.channelAccessToken,
    text,
    fetchImpl,
  );
}
