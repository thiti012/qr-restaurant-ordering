"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Edit3, Printer, RefreshCw, RotateCw, Search } from "lucide-react";
import type { AdminCategoryItem } from "@/components/admin/MenuFormModal";
import {
  OrderBillModal,
  type BillPickerMenuItem,
} from "@/components/admin/OrderBillModal";
import { ReceiptPrintModal } from "@/components/admin/ReceiptPrintModal";
import {
  LINE_NOTIFY_STATUS_META,
  ORDER_STATUS_META,
  ORDER_STATUSES,
  type OrderStatus,
} from "@/lib/order-status";
import type { OrderDTO } from "@/lib/order-types";
import { formatBaht } from "@/lib/pricing";
import { formatThaiDateTime, getBangkokDateString } from "@/lib/time";
import { TTSAnnouncer } from "@/components/admin/TTSAnnouncer";
import type { UserRole } from "@/lib/session";

const STATUS_TABS: Array<{ key: "all" | OrderStatus; label: string }> = [
  { key: "all", label: "ทั้งหมด" },
  { key: "pending", label: "รอรับออเดอร์" },
  { key: "accepted", label: "รับแล้ว" },
  { key: "preparing", label: "กำลังปรุง" },
  { key: "ready", label: "พร้อมเสิร์ฟ" },
  { key: "completed", label: "เสร็จสิ้น" },
  { key: "cancelled", label: "ยกเลิก" },
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [dateFilter, setDateFilter] = useState<string>(() =>
    getBangkokDateString(),
  );
  const [search, setSearch] = useState("");
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [menuItems, setMenuItems] = useState<BillPickerMenuItem[]>([]);
  const [billModalState, setBillModalState] = useState<{
    order: OrderDTO;
    mode: "complete" | "edit";
  } | null>(null);
  const [printOrder, setPrintOrder] = useState<OrderDTO | null>(null);

  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const onNewOrdersCallbacksRef = useRef<((orders: OrderDTO[]) => void) | null>(
    null,
  );

  // Placeholder event dispatch so Phase 6 TTSAnnouncer can listen cleanly via custom event
  const notifyNewPendingOrders = useCallback((freshOrders: OrderDTO[]) => {
    if (typeof window === "undefined") return;
    if (seenOrderIdsRef.current === null) {
      seenOrderIdsRef.current = new Set(freshOrders.map((o) => o.id));
      return;
    }
    const newlyArrived = freshOrders.filter(
      (o) => o.status === "pending" && !seenOrderIdsRef.current!.has(o.id),
    );
    for (const o of freshOrders) {
      seenOrderIdsRef.current.add(o.id);
    }
    if (newlyArrived.length > 0) {
      window.dispatchEvent(
        new CustomEvent("admin-new-orders", { detail: newlyArrived }),
      );
      onNewOrdersCallbacksRef.current?.(newlyArrived);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (dateFilter) params.set("date", dateFilter);
    if (search.trim()) params.set("search", search.trim());

    try {
      const res = await fetch(`/api/admin/orders?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const list: OrderDTO[] = data.orders ?? [];
      setOrders(list);
      notifyNewPendingOrders(list);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, dateFilter, search, notifyNewPendingOrders]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadOrders();
    });
    return () => {
      cancelled = true;
    };
  }, [loadOrders]);

  useEffect(() => {
    let active = true;
    const loadMeta = async () => {
      try {
        const [meRes, catRes, itemRes] = await Promise.all([
          fetch("/api/auth/me", { cache: "no-store" }),
          fetch("/api/admin/categories", { cache: "no-store" }),
          fetch("/api/admin/menu-items", { cache: "no-store" }),
        ]);
        if (!active) return;
        if (meRes.ok) {
          const meData = await meRes.json().catch(() => ({}));
          setUserRole(meData.user?.role ?? null);
        }
        if (catRes.ok) {
          const catData = await catRes.json().catch(() => ({}));
          setCategories(catData.categories ?? []);
        }
        if (itemRes.ok) {
          const itemData = await itemRes.json().catch(() => ({}));
          setMenuItems(itemData.items ?? []);
        }
      } catch {
        // Non-blocking fallback
      }
    };
    void loadMeta();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(loadOrders, 5000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    if (nextStatus === "completed") {
      const target = orders.find((o) => o.id === orderId);
      if (target) {
        setBillModalState({ order: target, mode: "complete" });
        return;
      }
    }

    setBusyOrderId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        await loadOrders();
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRetryLine = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await fetch(`/api/admin/orders/${orderId}/retry-line`, {
        method: "POST",
      });
      await loadOrders();
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1f1a17]">
            จัดการออเดอร์และประวัติ
          </h1>
          <p className="text-xs text-[#685d54]">
            อัปเดตออเดอร์ใหม่อัตโนมัติทุก 5 วินาที พร้อมรายละเอียดการปรับแต่งครบถ้วน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TTSAnnouncer />
          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#e8ded1] bg-white px-3.5 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#c84b31]" />
            รีเฟรชตอนนี้
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#685d54]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขออเดอร์, โต๊ะ, ชื่อลูกค้า..."
              className="h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] pl-9 pr-3 text-xs focus:border-[#c84b31] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDateFilter(getBangkokDateString())}
              className={`h-10 rounded-xl px-3 text-xs font-bold ${
                dateFilter === getBangkokDateString()
                  ? "bg-[#1f1a17] text-white"
                  : "border border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17]"
              }`}
            >
              วันนี้
            </button>
            <button
              type="button"
              onClick={() => setDateFilter("all")}
              className={`h-10 rounded-xl px-3 text-xs font-bold ${
                dateFilter === "all"
                  ? "bg-[#1f1a17] text-white"
                  : "border border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17]"
              }`}
            >
              ประวัติทั้งหมด
            </button>
            <input
              type="date"
              value={dateFilter === "all" ? "" : dateFilter}
              onChange={(e) => setDateFilter(e.target.value || "all")}
              className="h-10 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
              aria-label="กรองตามวันที่"
            />
          </div>
        </div>

        <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pt-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                statusFilter === tab.key
                  ? "bg-[#c84b31] text-white"
                  : "border border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17] hover:bg-[#f3ece1]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Orders Grid */}
      {loading ? (
        <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
          กำลังโหลดรายการออเดอร์...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
          ไม่พบออเดอร์ตามเงื่อนไขที่เลือก
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {orders.map((order) => {
            const statusMeta = ORDER_STATUS_META[order.status];
            const lineMeta = LINE_NOTIFY_STATUS_META[order.lineNotifyStatus];
            const isBusy = busyOrderId === order.id;

            return (
              <article
                key={order.id}
                data-testid={`admin-order-${order.orderNumber}`}
                data-open={
                  order.status !== "completed" && order.status !== "cancelled"
                }
                className={`flex flex-col justify-between rounded-2xl border p-4 shadow-sm ${
                  order.status !== "completed" && order.status !== "cancelled"
                    ? "border-emerald-300 bg-emerald-50"
                    : "border-[#e8ded1] bg-white"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#e8ded1] pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xl font-bold text-[#1f1a17] tabular-nums">
                          #{order.orderNumber}
                        </span>
                        {order.tableNumber ? (
                          <span className="rounded-full bg-[#2e6f40]/10 px-2.5 py-0.5 text-xs font-bold text-[#2e6f40]">
                            โต๊ะ {order.tableNumber}
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#f3ece1] px-2.5 py-0.5 text-xs font-semibold text-[#685d54]">
                            ไม่ระบุโต๊ะ
                          </span>
                        )}
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.labelTh}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#685d54]">
                        {formatThaiDateTime(order.createdAt)}
                        {order.customerName ? ` • ${order.customerName}` : ""}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xl font-bold text-[#c84b31] tabular-nums">
                        {formatBaht(order.totalAmount, order.currencySymbol)}
                      </p>
                      <span
                        className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${lineMeta.badgeClass}`}
                      >
                        {lineMeta.labelTh}
                      </span>
                    </div>
                  </div>

                  {/* Items & Customizations */}
                  <div className="mt-3 space-y-2.5">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-xl px-3 py-2.5 ${
                          item.isComped
                            ? "border border-emerald-200 bg-emerald-50/50"
                            : "bg-[#faf7f2]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <span className="text-sm font-bold text-[#1f1a17]">
                              {item.itemNameSnapshot} x{item.quantity}
                            </span>
                            {item.isComped && (
                              <span className="ml-2 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                แถมฟรี ฿0
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 text-sm font-bold text-[#1f1a17] tabular-nums">
                            {item.isComped ? (
                              <>
                                <span className="mr-1.5 text-xs font-normal text-[#685d54] line-through">
                                  {formatBaht(
                                    item.unitPriceSnapshot * item.quantity,
                                    order.currencySymbol,
                                  )}
                                </span>
                                <span className="text-emerald-700">
                                  {formatBaht(0, order.currencySymbol)}
                                </span>
                              </>
                            ) : (
                              formatBaht(item.lineTotal, order.currencySymbol)
                            )}
                          </span>
                        </div>
                        {item.options.length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-xs text-[#685d54]">
                            {item.options.map((opt) => (
                              <li key={opt.id}>
                                • {opt.optionNameSnapshot}:{" "}
                                <span className="font-medium text-[#1f1a17]">
                                  {opt.valueNameSnapshot}
                                </span>
                                {opt.priceDeltaSnapshot > 0
                                  ? ` (+${formatBaht(opt.priceDeltaSnapshot)})`
                                  : ""}
                              </li>
                            ))}
                          </ul>
                        )}
                        {item.specialInstructions && (
                          <p className="mt-1.5 text-xs font-semibold text-[#c84b31]">
                            คำขอพิเศษ: {item.specialInstructions}
                          </p>
                        )}
                        {item.isComped && item.compReason && (
                          <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                            เหตุผล: {item.compReason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  {order.customerNote && (
                    <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900">
                      หมายเหตุออเดอร์: {order.customerNote}
                    </p>
                  )}

                  {(order.discountAmount > 0 ||
                    order.adjustmentNote ||
                    order.adjustedByName) && (
                    <div className="mt-2.5 rounded-lg border border-[#e8ded1] bg-[#faf7f2] px-3 py-2 text-xs text-[#685d54]">
                      {order.discountAmount > 0 && (
                        <p className="font-bold text-[#c84b31]">
                          ส่วนลดท้ายบิล: -
                          {formatBaht(
                            order.discountAmount,
                            order.currencySymbol,
                          )}
                        </p>
                      )}
                      {order.adjustmentNote && (
                        <p>หมายเหตุแก้ไขบิล: {order.adjustmentNote}</p>
                      )}
                      {order.adjustedByName && (
                        <p className="text-[11px]">
                          ปรับแก้โดย: {order.adjustedByName}
                        </p>
                      )}
                    </div>
                  )}

                  {order.lineNotifyStatus === "failed" && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <span className="truncate">
                        แจ้งเตือน LINE ล้มเหลว: {order.lineNotifyError || "เกิดข้อผิดพลาด"}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRetryLine(order.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                      >
                        <RotateCw className="h-3 w-3" />
                        ส่ง LINE ซ้ำ
                      </button>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e8ded1] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {statusMeta.nextStatuses.map((nextSt) => (
                      <button
                        key={nextSt}
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(order.id, nextSt)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:opacity-50 ${
                          nextSt === "cancelled"
                            ? "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                            : "bg-[#2e6f40] text-white hover:bg-[#245932]"
                        }`}
                      >
                        {nextSt === "accepted" && "รับออเดอร์"}
                        {nextSt === "preparing" && "เริ่มปรุงอาหาร"}
                        {nextSt === "ready" && "อาหารพร้อมเสิร์ฟ"}
                        {nextSt === "completed" && "ปิดออเดอร์ (เสร็จสิ้น)"}
                        {nextSt === "cancelled" && "ยกเลิก"}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {order.status !== "cancelled" && (
                      <button
                        type="button"
                        onClick={() => setPrintOrder(order)}
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#e8ded1] bg-white px-2.5 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#c84b31]" />
                        ปริ้นบิล
                      </button>
                    )}

                    {order.status === "completed" &&
                      (userRole === "owner" || userRole === "manager") && (
                        <button
                          type="button"
                          onClick={() =>
                            setBillModalState({ order, mode: "edit" })
                          }
                          className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-2.5 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#2e6f40]" />
                          แก้ไขบิล
                        </button>
                      )}

                    <select
                      aria-label="เปลี่ยนสถานะออเดอร์"
                      value={order.status}
                      disabled={isBusy}
                      onChange={(e) =>
                        handleStatusChange(
                          order.id,
                          e.target.value as OrderStatus,
                        )
                      }
                      className="h-9 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-2.5 text-xs font-semibold"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_META[st].labelTh}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {billModalState && (
        <OrderBillModal
          order={billModalState.order}
          mode={billModalState.mode}
          categories={categories}
          menuItems={menuItems}
          onClose={() => setBillModalState(null)}
          onSaved={(updatedOrder, openPrintAfter) => {
            setBillModalState(null);
            void loadOrders();
            if (openPrintAfter) {
              setPrintOrder(updatedOrder);
            }
          }}
        />
      )}

      {printOrder && (
        <ReceiptPrintModal
          order={printOrder}
          onClose={() => setPrintOrder(null)}
        />
      )}
    </div>
  );
}
