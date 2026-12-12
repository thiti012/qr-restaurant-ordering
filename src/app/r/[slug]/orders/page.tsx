"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ClipboardList, RefreshCw, UtensilsCrossed } from "lucide-react";
import { ORDER_STATUS_META } from "@/lib/order-status";
import type { OrderDTO } from "@/lib/order-types";
import { formatBaht } from "@/lib/pricing";
import { formatThaiDateTime } from "@/lib/time";
import { useCart } from "@/store/cart-context";
import { cacheOrders } from "@/store/order-cache";

export default function CustomerOrderHistoryPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { recentOrders, hydrated } = useCart();

  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchBatchOrders = useCallback(async () => {
    if (recentOrders.length === 0) return;
    try {
      const res = await fetch(`/api/public/${slug}/orders/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orders: recentOrders.map((o) => ({
            orderId: o.orderId,
            token: o.publicToken,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.orders)) {
        cacheOrders(data.orders);
        setOrders(data.orders);
      }
    } finally {
      setLoading(false);
    }
  }, [slug, recentOrders]);

  useEffect(() => {
    if (!hydrated || recentOrders.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/public/${slug}/orders/batch`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orders: recentOrders.map((o) => ({
              orderId: o.orderId,
              token: o.publicToken,
            })),
          }),
        });
        const data = await res.json();
        if (!cancelled && res.ok && Array.isArray(data.orders)) {
          cacheOrders(data.orders);
          setOrders(data.orders);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, slug, recentOrders]);

  useEffect(() => {
    if (!hydrated || recentOrders.length === 0) return;
    const timer = setInterval(() => {
      void fetchBatchOrders();
    }, 10_000);
    return () => clearInterval(timer);
  }, [hydrated, recentOrders.length, fetchBatchOrders]);

  const visibleOrders = recentOrders.length === 0 ? [] : orders;
  const showLoading = !hydrated || (recentOrders.length > 0 && loading);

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
            ประวัติและสถานะออเดอร์
          </h1>
          <button
            type="button"
            onClick={fetchBatchOrders}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e8ded1] bg-white text-[#c84b31] hover:bg-[#f3ece1] active:scale-[0.95]"
            aria-label="รีเฟรชสถานะ"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-5">
        {showLoading ? (
          <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
            กำลังโหลดประวัติออเดอร์...
          </div>
        ) : visibleOrders.length === 0 ? (
          <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f3ece1] text-[#c84b31]">
              <ClipboardList className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#1f1a17]">
              ยังไม่มีประวัติการสั่งอาหาร
            </h2>
            <p className="mt-1 text-xs text-[#685d54]">
              ออเดอร์ที่คุณสั่งจากอุปกรณ์นี้จะแสดงสถานะล่าสุดที่นี่
            </p>
            <Link
              href={`/r/${slug}`}
              prefetch={true}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#c84b31] px-5 py-3 text-sm font-bold text-white"
            >
              <UtensilsCrossed className="h-4 w-4" />
              เลือกดูเมนูอาหาร
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleOrders.map((order) => {
              const statusMeta = ORDER_STATUS_META[order.status];
              return (
                <Link
                  key={order.id}
                  href={`/r/${slug}/orders/${order.id}?token=${encodeURIComponent(order.publicToken)}`}
                  className="block rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm transition hover:border-[#c84b31]/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-[#1f1a17] tabular-nums">
                          #{order.orderNumber}
                        </span>
                        {order.tableNumber && (
                          <span className="rounded-full bg-[#f3ece1] px-2.5 py-0.5 text-[11px] font-semibold text-[#1f1a17]">
                            โต๊ะ {order.tableNumber}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#685d54]">
                        {formatThaiDateTime(order.createdAt)}
                      </p>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-bold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.labelTh}
                    </span>
                  </div>

                  <div className="mt-3 border-t border-[#e8ded1] pt-2.5 text-xs text-[#685d54]">
                    {order.items
                      .map((i) => `${i.itemNameSnapshot} x${i.quantity}`)
                      .join(", ")}
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#c84b31]">
                      แตะเพื่อดูรายละเอียด →
                    </span>
                    <span className="text-base font-bold text-[#1f1a17] tabular-nums">
                      {formatBaht(order.totalAmount, order.currencySymbol)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
