"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  Banknote,
  BarChart3,
  Receipt,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { formatBaht } from "@/lib/pricing";
import { getBangkokDateString } from "@/lib/time";

type RangeKey = "today" | "7d" | "30d" | "custom";

interface SeriesPoint {
  key: string;
  label: string;
  revenue: number;
  orders: number;
}

interface TopItem {
  key: string;
  menuItemId: string | null;
  name: string;
  categoryName: string;
  quantitySold: number;
  compedQuantity: number;
  revenue: number;
}

interface AnalyticsPayload {
  range: RangeKey;
  startDate: string;
  endDate: string;
  currencySymbol: string;
  summary: {
    completedRevenue: number;
    completedOrders: number;
    averageOrderValue: number;
    completedDiscount: number;
    adjustedOrders?: number;
    compedCount: number;
    compedValue: number;
    activeOrders: number;
    activeRevenue: number;
    cancelledOrders: number;
    prevCompletedRevenue: number;
    prevCompletedOrders: number;
    revenueChangePct: number | null;
    ordersChangePct: number | null;
  };
  granularity: "hour" | "day";
  series: SeriesPoint[];
  topByQuantity: TopItem[];
  topByRevenue: TopItem[];
}

function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct === null) {
    return (
      <span className="inline-flex items-center rounded-full bg-[#eef7f0] px-2 py-0.5 text-[10px] font-bold text-[#2e6f40]">
        เริ่มมียอดใหม่
      </span>
    );
  }
  if (pct === 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-[#f3ece1] px-2 py-0.5 text-[10px] font-semibold text-[#685d54]">
        0% เทียบช่วงก่อน
      </span>
    );
  }
  const up = pct > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
        up ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
      }`}
    >
      {up ? (
        <TrendingUp className="h-3 w-3" />
      ) : (
        <TrendingDown className="h-3 w-3" />
      )}
      {up ? `+${pct}%` : `${pct}%`}
    </span>
  );
}

export function AnalyticsDashboardClient() {
  const [range, setRange] = useState<RangeKey>("today");
  const todayStr = useMemo(() => getBangkokDateString(), []);
  const [customFrom, setCustomFrom] = useState(todayStr);
  const [customTo, setCustomTo] = useState(todayStr);
  const [appliedCustom, setAppliedCustom] = useState<{
    from: string;
    to: string;
  }>({ from: todayStr, to: todayStr });

  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [topSort, setTopSort] = useState<"qty" | "revenue">("qty");
  const [selectedPointKey, setSelectedPointKey] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setError(null);
    const params = new URLSearchParams({ range });
    if (range === "custom") {
      params.set("from", appliedCustom.from);
      params.set("to", appliedCustom.to);
    }

    try {
      const res = await fetch(`/api/admin/analytics?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "ไม่สามารถโหลดข้อมูลยอดขายได้");
        return;
      }
      setData(json as AnalyticsPayload);
      setSelectedPointKey(null);
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อโหลดข้อมูลยอดขายได้");
    } finally {
      setLoading(false);
    }
  }, [range, appliedCustom]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadAnalytics();
    });
    return () => {
      cancelled = true;
    };
  }, [loadAnalytics]);

  const symbol = data?.currencySymbol ?? "฿";

  // Trim single-day hourly bars to [minHour..maxHour] covering at least 08:00..22:00 + any active hours
  const visibleSeries = useMemo(() => {
    if (!data) return [];
    if (data.granularity === "day") return data.series;
    let minH = 8;
    let maxH = 22;
    for (const pt of data.series) {
      const h = Number.parseInt(pt.key, 10);
      if ((pt.revenue > 0 || pt.orders > 0) && Number.isFinite(h)) {
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
    return data.series.filter((pt) => {
      const h = Number.parseInt(pt.key, 10);
      return h >= minH && h <= maxH;
    });
  }, [data]);

  const maxChartRevenue = useMemo(() => {
    let max = 0;
    for (const pt of visibleSeries) {
      if (pt.revenue > max) max = pt.revenue;
    }
    return max;
  }, [visibleSeries]);

  const activePoint = useMemo(() => {
    if (visibleSeries.length === 0) return null;
    if (selectedPointKey) {
      return visibleSeries.find((p) => p.key === selectedPointKey) ?? null;
    }
    return visibleSeries.reduce<SeriesPoint | null>((best, pt) => {
      if (!best || pt.revenue > best.revenue) return pt;
      return best;
    }, null);
  }, [visibleSeries, selectedPointKey]);

  const topItems = useMemo(() => {
    if (!data) return [];
    return topSort === "qty" ? data.topByQuantity : data.topByRevenue;
  }, [data, topSort]);

  const topMaxMetric = useMemo(() => {
    let max = 0;
    for (const item of topItems) {
      const metric = topSort === "qty" ? item.quantitySold : item.revenue;
      if (metric > max) max = metric;
    }
    return max;
  }, [topItems, topSort]);

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setRange("custom");
    setAppliedCustom({ from: customFrom, to: customTo });
  };

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1f1a17]">
            แดชบอร์ดยอดขาย & เมนูขายดี
          </h1>
          <p className="text-xs text-[#685d54]">
            {data
              ? `คำนวณรายได้จริงจากออเดอร์ที่ "เสร็จสิ้น" แล้ว ช่วงวันที่ ${data.startDate}${
                  data.endDate !== data.startDate ? ` ถึง ${data.endDate}` : ""
                }`
              : "คำนวณรายได้จริงจากออเดอร์ที่ปิดยอดเสร็จสิ้นแล้ว"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#e8ded1] bg-white p-1">
            {(
              [
                { key: "today", label: "วันนี้" },
                { key: "7d", label: "7 วันล่าสุด" },
                { key: "30d", label: "30 วันล่าสุด" },
                { key: "custom", label: "เลือกวันเอง" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  if (opt.key !== range) setLoading(true);
                  setRange(opt.key);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  range === opt.key
                    ? "bg-[#c84b31] text-white"
                    : "text-[#685d54] hover:text-[#1f1a17]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadAnalytics();
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#e8ded1] bg-white px-3 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#c84b31]" />
            รีเฟรช
          </button>
        </div>
      </div>

      {range === "custom" && (
        <form
          onSubmit={handleApplyCustom}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm"
        >
          <div>
            <label className="block text-[11px] font-bold text-[#685d54]">
              ตั้งแต่วันที่
            </label>
            <input
              type="date"
              required
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="mt-1 h-9 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#685d54]">
              ถึงวันที่
            </label>
            <input
              type="date"
              required
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="mt-1 h-9 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs font-semibold"
            />
          </div>
          <button
            type="submit"
            className="h-9 rounded-xl bg-[#1f1a17] px-4 text-xs font-bold text-white hover:bg-[#332c28]"
          >
            ดูรายงาน
          </button>
        </form>
      )}

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl border border-[#e8ded1] bg-white p-10 text-center text-sm text-[#685d54]">
          กำลังโหลดรายงานยอดขาย...
        </div>
      ) : data ? (
        <>
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#685d54]">
                <span>รายได้รวม (เสร็จสิ้น)</span>
                <Banknote className="h-4 w-4 text-[#2e6f40]" />
              </div>
              <p className="mt-2 text-3xl font-bold text-[#2e6f40] tabular-nums">
                {formatBaht(data.summary.completedRevenue, symbol)}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <DeltaBadge pct={data.summary.revenueChangePct} />
                <span className="text-[11px] text-[#685d54] tabular-nums">
                  ก่อนหน้า {formatBaht(data.summary.prevCompletedRevenue, symbol)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#685d54]">
                <span>จำนวนบิลเสร็จสิ้น</span>
                <Receipt className="h-4 w-4 text-[#c84b31]" />
              </div>
              <p className="mt-2 text-3xl font-bold text-[#1f1a17] tabular-nums">
                {data.summary.completedOrders}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <DeltaBadge pct={data.summary.ordersChangePct} />
                <span className="text-[11px] text-[#685d54] tabular-nums">
                  ยกเลิก {data.summary.cancelledOrders} บิล
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#685d54]">
                <span>ยอดเฉลี่ยต่อบิล</span>
                <ShoppingBag className="h-4 w-4 text-[#d9822b]" />
              </div>
              <p className="mt-2 text-3xl font-bold text-[#1f1a17] tabular-nums">
                {formatBaht(data.summary.averageOrderValue, symbol)}
              </p>
              <p className="mt-2 text-[11px] text-[#685d54] tabular-nums">
                กำลังดำเนินการ {data.summary.activeOrders} บิล (
                {formatBaht(data.summary.activeRevenue, symbol)})
              </p>
            </div>

            <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#685d54]">
                <span>ส่วนลด &amp; บิลที่แก้ไข</span>
                <SlidersHorizontal className="h-4 w-4 text-[#c84b31]" />
              </div>
              <p className="mt-2 text-3xl font-bold text-[#c84b31] tabular-nums">
                {formatBaht(data.summary.completedDiscount, symbol)}
              </p>
              <p className="mt-2 text-[11px] text-[#685d54] tabular-nums">
                แก้ไขบิลแล้ว {data.summary.adjustedOrders ?? 0} บิล
                {data.summary.compedCount > 0
                  ? ` • ฟรีเดิม ${data.summary.compedCount}`
                  : ""}
              </p>
            </div>
          </div>

          {/* Revenue Bar Chart + Top 10 Best-Sellers */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Revenue Bar Chart */}
            <section className="rounded-2xl border border-[#e8ded1] bg-white p-5 shadow-sm lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8ded1] pb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#c84b31]" />
                  <div>
                    <h2 className="text-base font-bold text-[#1f1a17]">
                      {data.granularity === "hour"
                        ? "กราฟรายได้รายชั่วโมง"
                        : "กราฟรายได้รายวัน"}
                    </h2>
                    <p className="text-[11px] text-[#685d54]">
                      แตะที่แท่งกราฟเพื่อดูยอดขายและจำนวนบิลในแต่ละช่วง
                    </p>
                  </div>
                </div>

                {activePoint && activePoint.revenue > 0 && (
                  <div className="rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-1.5 text-right">
                    <p className="text-[11px] font-semibold text-[#685d54]">
                      ช่วง {activePoint.label}
                    </p>
                    <p className="text-xs font-bold text-[#c84b31] tabular-nums">
                      {formatBaht(activePoint.revenue, symbol)} (
                      {activePoint.orders} บิล)
                    </p>
                  </div>
                )}
              </div>

              {maxChartRevenue === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center text-center text-sm text-[#685d54]">
                  <BarChart3 className="mb-2 h-8 w-8 text-[#e8ded1]" />
                  <p className="font-semibold">
                    ยังไม่มียอดขายที่ปิดออเดอร์แล้วในช่วงเวลานี้
                  </p>
                  <p className="mt-1 text-xs">
                    เมื่อร้านกด &quot;ปิดออเดอร์ (เสร็จสิ้น)&quot; กราฟยอดขายจะแสดงที่นี่ทันที
                  </p>
                </div>
              ) : (
                <div className="mt-4">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-[#685d54] tabular-nums">
                    <span>สูงสุด {formatBaht(maxChartRevenue, symbol)}</span>
                    <span>
                      กึ่งกลาง {formatBaht(Math.round(maxChartRevenue / 2), symbol)}
                    </span>
                  </div>

                  <div className="no-scrollbar mt-2 overflow-x-auto pb-2">
                    <div
                      className="flex h-56 items-end gap-1.5 border-b border-[#e8ded1] px-1 pt-4"
                      style={{
                        minWidth:
                          visibleSeries.length > 16
                            ? `${visibleSeries.length * 28}px`
                            : undefined,
                      }}
                    >
                      {visibleSeries.map((pt) => {
                        const pct =
                          maxChartRevenue > 0
                            ? Math.round((pt.revenue / maxChartRevenue) * 100)
                            : 0;
                        const isSelected = activePoint?.key === pt.key;
                        return (
                          <button
                            key={pt.key}
                            type="button"
                            onClick={() => setSelectedPointKey(pt.key)}
                            onMouseEnter={() => setSelectedPointKey(pt.key)}
                            className="group flex h-full min-w-[18px] flex-1 flex-col items-center justify-end focus:outline-none"
                            title={`${pt.label}: ${formatBaht(pt.revenue, symbol)} (${pt.orders} บิล)`}
                          >
                            <div className="flex w-full flex-1 items-end justify-center">
                              <div
                                className={`w-full max-w-[28px] rounded-t-lg transition-all ${
                                  pt.revenue === 0
                                    ? "h-[3px] bg-[#e8ded1]"
                                    : isSelected
                                      ? "bg-[#c84b31] shadow-sm"
                                      : "bg-[#c84b31]/75 group-hover:bg-[#c84b31]"
                                }`}
                                style={{
                                  height:
                                    pt.revenue > 0
                                      ? `${Math.max(6, pct)}%`
                                      : "3px",
                                }}
                              />
                            </div>
                            <span
                              className={`mt-1.5 text-[10px] tabular-nums ${
                                isSelected
                                  ? "font-bold text-[#c84b31]"
                                  : "text-[#685d54]"
                              }`}
                            >
                              {pt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Top 10 Best-Sellers */}
            <section className="rounded-2xl border border-[#e8ded1] bg-white p-5 shadow-sm lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8ded1] pb-3">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#d9822b]" />
                  <h2 className="text-base font-bold text-[#1f1a17]">
                    Top 10 เมนูขายดี
                  </h2>
                </div>

                <div className="inline-flex rounded-xl border border-[#e8ded1] bg-[#faf7f2] p-0.5">
                  <button
                    type="button"
                    onClick={() => setTopSort("qty")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      topSort === "qty"
                        ? "bg-[#1f1a17] text-white"
                        : "text-[#685d54] hover:text-[#1f1a17]"
                    }`}
                  >
                    ตามจำนวน
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopSort("revenue")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      topSort === "revenue"
                        ? "bg-[#1f1a17] text-white"
                        : "text-[#685d54] hover:text-[#1f1a17]"
                    }`}
                  >
                    ตามยอดเงิน
                  </button>
                </div>
              </div>

              {topItems.length === 0 ? (
                <div className="flex h-64 items-center justify-center text-center text-sm text-[#685d54]">
                  ยังไม่มีรายการเมนูขายดีในช่วงเวลานี้
                </div>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {topItems.map((item, idx) => {
                    const metric =
                      topSort === "qty" ? item.quantitySold : item.revenue;
                    const barWidthPct =
                      topMaxMetric > 0
                        ? Math.max(6, Math.round((metric / topMaxMetric) * 100))
                        : 0;
                    const rankClass =
                      idx === 0
                        ? "bg-amber-400 text-[#1f1a17]"
                        : idx === 1
                          ? "bg-stone-300 text-[#1f1a17]"
                          : idx === 2
                            ? "bg-amber-700 text-white"
                            : "bg-[#f3ece1] text-[#685d54]";

                    return (
                      <div
                        key={item.key}
                        className="rounded-xl border border-[#e8ded1]/80 bg-[#faf7f2]/60 px-3 py-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span
                              className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${rankClass}`}
                            >
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#1f1a17]">
                                {item.name}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#685d54]">
                                <span className="rounded-full bg-white px-2 py-0.5 font-semibold">
                                  {item.categoryName}
                                </span>
                                {item.compedQuantity > 0 && (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                                    แถมฟรี {item.compedQuantity}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right tabular-nums">
                            <p className="text-xs font-bold text-[#c84b31]">
                              {formatBaht(item.revenue, symbol)}
                            </p>
                            <p className="text-[11px] font-semibold text-[#1f1a17]">
                              {item.quantitySold} รายการ
                            </p>
                          </div>
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e8ded1]">
                          <div
                            className="h-full rounded-full bg-[#2e6f40]"
                            style={{ width: `${barWidthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
