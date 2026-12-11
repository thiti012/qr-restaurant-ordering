"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  ChefHat,
  ClipboardList,
  Clock,
  QrCode,
  UtensilsCrossed,
} from "lucide-react";
import { ORDER_STATUS_META } from "@/lib/order-status";
import type { OrderDTO } from "@/lib/order-types";
import { formatBaht } from "@/lib/pricing";
import { formatThaiTimeOnly } from "@/lib/time";

interface DashboardStats {
  todayDate: string;
  totalToday: number;
  pendingCount: number;
  preparingCount: number;
  readyCount: number;
  completedRevenueToday: number;
  activeRevenueToday: number;
}

export default function AdminOverviewPage() {
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/orders?date=today&limit=15", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setOrders(data.orders ?? []);
      setStats(data.stats ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 8000);
    return () => clearInterval(timer);
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1f1a17]">
            ภาพรวมร้านวันนี้
          </h1>
          <p className="text-xs text-[#685d54]">
            สรุปออเดอร์และยอดขายประจำวันที่ {stats?.todayDate ?? "..."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#c84b31] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#ad3c24]"
          >
            <ClipboardList className="h-4 w-4" />
            เปิดคิวออเดอร์สด
          </Link>
          <Link
            href="/admin/qr"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e8ded1] bg-white px-4 py-2.5 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
          >
            <QrCode className="h-4 w-4 text-[#c84b31]" />
            สร้าง QR Code
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#685d54]">
            <span>ออเดอร์รอรับ</span>
            <Clock className="h-4 w-4 text-[#d9822b]" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#d9822b] tabular-nums">
            {stats?.pendingCount ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#685d54]">รายการใหม่ที่รอรับ</p>
        </div>

        <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#685d54]">
            <span>กำลังปรุง / พร้อมเสิร์ฟ</span>
            <ChefHat className="h-4 w-4 text-[#c84b31]" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#1f1a17] tabular-nums">
            {(stats?.preparingCount ?? 0) + (stats?.readyCount ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#685d54]">กำลังดำเนินการในครัว</p>
        </div>

        <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#685d54]">
            <span>ออเดอร์ทั้งหมดวันนี้</span>
            <UtensilsCrossed className="h-4 w-4 text-[#2e6f40]" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#1f1a17] tabular-nums">
            {stats?.totalToday ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#685d54]">รวมทุกสถานะวันนี้</p>
        </div>

        <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#685d54]">
            <span>ยอดขายวันนี้ (ไม่รวมยกเลิก)</span>
            <Banknote className="h-4 w-4 text-[#2e6f40]" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#2e6f40] tabular-nums">
            {formatBaht(stats?.activeRevenueToday ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#685d54]">
            ปิดยอดเสร็จสิ้น {formatBaht(stats?.completedRevenueToday ?? 0)}
          </p>
        </div>
      </div>

      {/* Recent Orders Today */}
      <section className="rounded-2xl border border-[#e8ded1] bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-[#e8ded1] pb-3">
          <h2 className="text-base font-bold text-[#1f1a17]">
            ออเดอร์ล่าสุดวันนี้
          </h2>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#c84b31] hover:underline"
          >
            จัดการออเดอร์ทั้งหมด
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-[#685d54]">
            กำลังโหลดข้อมูล...
          </p>
        ) : orders.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#685d54]">
            ยังไม่มีออเดอร์เข้ามาในวันนี้
          </p>
        ) : (
          <div className="divide-y divide-[#e8ded1]">
            {orders.map((order) => {
              const meta = ORDER_STATUS_META[order.status];
              return (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-[#1f1a17] tabular-nums">
                        #{order.orderNumber}
                      </span>
                      {order.tableNumber && (
                        <span className="rounded-full bg-[#f3ece1] px-2.5 py-0.5 text-[11px] font-semibold">
                          โต๊ะ {order.tableNumber}
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.labelTh}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#685d54]">
                      {order.items
                        .map((i) => `${i.itemNameSnapshot} x${i.quantity}`)
                        .join(", ")}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-bold text-[#c84b31] tabular-nums">
                      {formatBaht(order.totalAmount)}
                    </p>
                    <p className="text-[11px] text-[#685d54]">
                      {formatThaiTimeOnly(order.createdAt)} น.
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
