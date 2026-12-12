"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  ClipboardList,
  RefreshCw,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import {
  ORDER_STATUS_META,
  ORDER_STEPPER_FLOW,
} from "@/lib/order-status";
import type { OrderDTO } from "@/lib/order-types";
import { formatBaht } from "@/lib/pricing";
import { formatThaiDateTime } from "@/lib/time";
import { useCart } from "@/store/cart-context";
import { cacheOrder, getCachedOrder } from "@/store/order-cache";

function OrderConfirmationContent() {
  const params = useParams<{ slug: string; orderId: string }>();
  const searchParams = useSearchParams();
  const slug = params.slug;
  const orderId = params.orderId;
  const queryToken = searchParams.get("token") ?? "";

  const { recentOrders, hydrated, saveRecentOrder } = useCart();

  const resolvedToken = useMemo(() => {
    if (queryToken) return queryToken;
    const found = recentOrders.find((o) => o.orderId === orderId);
    return found?.publicToken ?? "";
  }, [queryToken, recentOrders, orderId]);

  const [order, setOrder] = useState<OrderDTO | null>(() =>
    getCachedOrder(orderId),
  );
  const [loading, setLoading] = useState(() => !getCachedOrder(orderId));
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchOrder = useCallback(async () => {
    if (!resolvedToken) return;
    try {
      const res = await fetch(
        `/api/public/${slug}/orders/${orderId}?token=${encodeURIComponent(resolvedToken)}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok) {
        setFetchError(data.error || "ไม่สามารถโหลดข้อมูลออเดอร์ได้");
        setLoading(false);
        return;
      }
      cacheOrder(data.order);
      setOrder(data.order);
      setFetchError(null);
      setLoading(false);
    } catch {
      setFetchError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      setLoading(false);
    }
  }, [slug, orderId, resolvedToken]);

  useEffect(() => {
    if (!hydrated || !resolvedToken) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/public/${slug}/orders/${orderId}?token=${encodeURIComponent(resolvedToken)}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setFetchError(data.error || "ไม่สามารถโหลดข้อมูลออเดอร์ได้");
          setLoading(false);
          return;
        }
        cacheOrder(data.order);
        setOrder(data.order);
        setFetchError(null);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setFetchError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, resolvedToken, slug, orderId]);

  useEffect(() => {
    if (order && queryToken) {
      saveRecentOrder({
        orderId: order.id,
        publicToken: order.publicToken,
        orderNumber: order.orderNumber,
        tableNumber: order.tableNumber,
        totalAmount: order.totalAmount,
        createdAt: order.createdAt,
      });
    }
  }, [order, queryToken, saveRecentOrder]);

  useEffect(() => {
    if (!order) return;
    if (order.status === "completed" || order.status === "cancelled") return;
    const timer = setInterval(() => {
      void fetchOrder();
    }, 8000);
    return () => clearInterval(timer);
  }, [order, fetchOrder]);

  const missingTokenError =
    hydrated && !resolvedToken && !order
      ? "ไม่พบโทเค็นยืนยันออเดอร์ กรุณาเปิดจากประวัติออเดอร์ของคุณ"
      : null;

  const displayError = missingTokenError ?? fetchError;
  const isLoading = !order && (!hydrated || (Boolean(resolvedToken) && loading));

  const statusMeta = order ? ORDER_STATUS_META[order.status] : null;
  const activeStepIndex = order
    ? ORDER_STEPPER_FLOW.indexOf(order.status)
    : -1;

  return (
    <div className="min-h-screen bg-[#faf7f2] pb-16">
      <header className="sticky top-0 z-30 border-b border-[#e8ded1] bg-[#faf7f2]/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <Link
            href={`/r/${slug}`}
            prefetch={true}
            className="rounded-full border border-[#e8ded1] bg-white px-3.5 py-2 text-xs font-bold text-[#1f1a17] transition hover:bg-[#f3ece1] active:scale-[0.96]"
          >
            ← กลับหน้าเมนู
          </Link>
          <h1 className="text-base font-bold text-[#1f1a17]">
            สถานะคำสั่งซื้อ
          </h1>
          <Link
            href={`/r/${slug}/orders`}
            prefetch={true}
            className="flex items-center gap-1 rounded-full border border-[#e8ded1] bg-white px-3 py-2 text-xs font-semibold text-[#1f1a17] transition hover:bg-[#f3ece1] active:scale-[0.96]"
          >
            <ClipboardList className="h-3.5 w-3.5 text-[#c84b31]" />
            ประวัติ
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-5">
        {isLoading ? (
          <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
            กำลังตรวจสอบข้อมูลออเดอร์...
          </div>
        ) : displayError || !order || !statusMeta ? (
          <div className="rounded-2xl border border-red-200 bg-white p-8 text-center">
            <XCircle className="mx-auto h-10 w-10 text-red-500" />
            <p className="mt-3 text-sm font-bold text-[#1f1a17]">
              {displayError || "ไม่พบออเดอร์นี้"}
            </p>
            <Link
              href={`/r/${slug}`}
              className="mt-4 inline-block rounded-xl bg-[#c84b31] px-5 py-2.5 text-xs font-bold text-white"
            >
              กลับหน้าเมนูหลัก
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Hero Confirmation Card */}
            <section className="rounded-2xl border border-[#e8ded1] bg-white p-5 text-center shadow-sm">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#2e6f40]/10 text-[#2e6f40]">
                {order.status === "cancelled" ? (
                  <XCircle className="h-8 w-8 text-red-600" />
                ) : order.status === "preparing" ? (
                  <ChefHat className="h-8 w-8 text-[#d9822b]" />
                ) : (
                  <CheckCircle2 className="h-8 w-8" />
                )}
              </div>

              <p className="mt-3 text-xs font-semibold text-[#685d54]">
                หมายเลขคำสั่งซื้อ
              </p>
              <h2 className="mt-0.5 text-4xl font-bold tracking-tight text-[#1f1a17] tabular-nums">
                #{order.orderNumber}
              </h2>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${statusMeta.badgeClass}`}
                >
                  {statusMeta.labelTh}
                </span>
                {order.tableNumber && (
                  <span className="inline-flex items-center rounded-full bg-[#f3ece1] px-3 py-1 text-xs font-semibold text-[#1f1a17]">
                    โต๊ะ {order.tableNumber}
                  </span>
                )}
              </div>

              <p className="mt-2 text-xs text-[#685d54]">
                {statusMeta.descriptionTh}
              </p>

              <div className="mt-4 flex items-center justify-center gap-4 text-[11px] text-[#685d54]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  สั่งเมื่อ {formatThaiDateTime(order.createdAt)}
                </span>
                <button
                  type="button"
                  onClick={fetchOrder}
                  className="inline-flex items-center gap-1 font-semibold text-[#c84b31] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  อัปเดตสถานะ
                </button>
              </div>
            </section>

            {/* Progress Stepper */}
            {order.status !== "cancelled" && (
              <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
                <h3 className="text-sm font-bold text-[#1f1a17]">
                  ขั้นตอนการเตรียมอาหาร
                </h3>
                <div className="mt-4 grid grid-cols-5 gap-1">
                  {ORDER_STEPPER_FLOW.map((stepStatus, idx) => {
                    const meta = ORDER_STATUS_META[stepStatus];
                    const reached = idx <= activeStepIndex;
                    return (
                      <div
                        key={stepStatus}
                        className="flex flex-col items-center text-center"
                      >
                        <div
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
                            reached
                              ? "bg-[#2e6f40] text-white"
                              : "border border-[#e8ded1] bg-[#faf7f2] text-[#685d54]"
                          }`}
                        >
                          {idx + 1}
                        </div>
                        <span
                          className={`mt-1.5 text-[10px] leading-tight ${
                            reached
                              ? "font-bold text-[#1f1a17]"
                              : "text-[#685d54]"
                          }`}
                        >
                          {meta.labelTh}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Order Items Snapshot */}
            <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#e8ded1] pb-3">
                <h3 className="text-base font-bold text-[#1f1a17]">
                  รายการอาหารที่สั่ง
                </h3>
                <span className="text-xs text-[#685d54] tabular-nums">
                  {order.items.reduce((acc, i) => acc + i.quantity, 0)} รายการ
                </span>
              </div>

              <div className="divide-y divide-[#e8ded1]">
                {order.items.map((item) => (
                  <div key={item.id} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#1f1a17]">
                          {item.itemNameSnapshot}{" "}
                          <span className="text-[#c84b31]">
                            x{item.quantity}
                          </span>
                        </p>
                        {item.options.length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-xs text-[#685d54]">
                            {item.options.map((opt) => (
                              <li key={opt.id}>
                                • {opt.optionNameSnapshot}:{" "}
                                {opt.valueNameSnapshot}
                                {opt.priceDeltaSnapshot > 0
                                  ? ` (+${formatBaht(opt.priceDeltaSnapshot, order.currencySymbol)})`
                                  : ""}
                              </li>
                            ))}
                          </ul>
                        )}
                        {item.specialInstructions && (
                          <p className="mt-1.5 inline-block rounded-md bg-[#faf7f2] px-2 py-1 text-xs text-[#c84b31]">
                            คำขอพิเศษ: {item.specialInstructions}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-sm font-bold text-[#1f1a17] tabular-nums">
                        {formatBaht(item.lineTotal, order.currencySymbol)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {(order.customerName || order.customerNote) && (
                <div className="mt-2 space-y-1 rounded-xl bg-[#faf7f2] p-3 text-xs text-[#685d54]">
                  {order.customerName && (
                    <p>ชื่อผู้สั่ง: {order.customerName}</p>
                  )}
                  {order.customerNote && (
                    <p>หมายเหตุ: {order.customerNote}</p>
                  )}
                </div>
              )}

              <div className="mt-4 flex items-center justify-between border-t border-[#e8ded1] pt-3">
                <span className="text-base font-bold text-[#1f1a17]">
                  ยอดรวมทั้งสิ้น
                </span>
                <span className="text-2xl font-bold text-[#c84b31] tabular-nums">
                  {formatBaht(order.totalAmount, order.currencySymbol)}
                </span>
              </div>
            </section>

            <div className="flex gap-3">
              <Link
                href={`/r/${slug}`}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#c84b31] py-3.5 text-sm font-bold text-white hover:bg-[#ad3c24]"
              >
                <UtensilsCrossed className="h-4 w-4" />
                สั่งอาหารเพิ่ม
              </Link>
              <Link
                href={`/r/${slug}/orders`}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#e8ded1] bg-white py-3.5 text-sm font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
              >
                ดูประวัติออเดอร์
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function OrderConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf7f2] p-8 text-center text-sm text-[#685d54]">
          กำลังตรวจสอบข้อมูลออเดอร์...
        </div>
      }
    >
      <OrderConfirmationContent />
    </Suspense>
  );
}
