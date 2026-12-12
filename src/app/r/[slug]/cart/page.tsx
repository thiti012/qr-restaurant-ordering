"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  ArrowRight,
  UtensilsCrossed,
} from "lucide-react";
import { useCart } from "@/store/cart-context";
import { useMenuCatalog } from "@/store/menu-context";
import { cacheOrder } from "@/store/order-cache";
import { getCartLinePrices } from "@/lib/cart";
import { formatBaht } from "@/lib/pricing";

export default function ShoppingCartPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params.slug;
  const menuCtx = useMenuCatalog();

  const {
    items,
    tableNumber,
    setTableNumber,
    updateQuantity,
    removeItem,
    clearCart,
    total,
    itemCount,
    hydrated,
    saveRecentOrder,
  } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0 || submitting) return;

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/public/${slug}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          tableNumber: tableNumber.trim() || null,
          customerName: customerName.trim() || null,
          customerNote: customerNote.trim() || null,
          items: items.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
            optionValueIds: item.selectedOptions.map((o) => o.optionValueId),
            specialInstructions: item.specialInstructions || null,
          })),
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        if (response.status === 400) {
          void menuCtx?.refreshMenu();
        }
        setErrorMessage(
          payload.error || "ไม่สามารถส่งคำสั่งซื้อได้ กรุณาลองใหม่อีกครั้ง",
        );
        setSubmitting(false);
        return;
      }

      cacheOrder(payload.order);
      saveRecentOrder({
        orderId: payload.order.id,
        publicToken: payload.order.publicToken,
        orderNumber: payload.order.orderNumber,
        tableNumber: payload.order.tableNumber,
        totalAmount: payload.order.totalAmount,
        createdAt: payload.order.createdAt,
      });

      clearCart();
      router.push(
        `/r/${slug}/orders/${payload.order.id}?token=${encodeURIComponent(
          payload.order.publicToken,
        )}`,
      );
    } catch {
      setErrorMessage("การเชื่อมต่อขัดข้อง กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf7f2] pb-32">
      <header className="sticky top-0 z-30 border-b border-[#e8ded1] bg-[#faf7f2]/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={`/r/${slug}`}
              prefetch={true}
              className="rounded-full border border-[#e8ded1] bg-white px-3.5 py-2 text-xs font-bold text-[#1f1a17] transition hover:bg-[#f3ece1] active:scale-[0.96]"
            >
              ← กลับหน้าเมนู
            </Link>
            <h1 className="text-lg font-bold text-[#1f1a17]">ตะกร้าสินค้า</h1>
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-semibold text-[#685d54] hover:text-red-600"
            >
              ล้างตะกร้า
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {!hydrated ? (
          <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
            กำลังโหลดตะกร้าสินค้า...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f3ece1] text-[#c84b31]">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#1f1a17]">
              ตะกร้าของคุณยังว่างอยู่
            </h2>
            <p className="mt-1 text-xs text-[#685d54]">
              เลือกเมนูขนมจีนและเครื่องเคียงที่คุณชื่นชอบเพื่อเริ่มสั่งอาหาร
            </p>
            <Link
              href={`/r/${slug}`}
              prefetch={true}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#c84b31] px-5 py-3 text-sm font-bold text-white hover:bg-[#ad3c24] active:scale-[0.98]"
            >
              <UtensilsCrossed className="h-4 w-4" />
              เลือกดูเมนูอาหาร
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="space-y-4">
            {/* Cart Items List */}
            <section className="space-y-3">
              {items.map((item) => {
                const prices = getCartLinePrices(item);
                return (
                  <div
                    key={item.key}
                    className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]"
                  >
                    <div className="flex gap-3">
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.itemName}
                          className="h-20 w-20 shrink-0 rounded-xl object-cover bg-[#f3ece1]"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-bold text-[#1f1a17]">
                            {item.itemName}
                          </h3>
                          <button
                            type="button"
                            onClick={() => removeItem(item.key)}
                            className="rounded-lg p-1 text-[#685d54] hover:bg-red-50 hover:text-red-600"
                            aria-label={`ลบ ${item.itemName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <p className="text-xs text-[#685d54] tabular-nums">
                          ราคาพื้นฐาน {formatBaht(prices.basePrice)}
                          {prices.optionsTotal > 0
                            ? ` + ตัวเลือกเพิ่มเติม ${formatBaht(prices.optionsTotal)}`
                            : ""}
                        </p>

                        {item.selectedOptions.length > 0 && (
                          <ul className="mt-2 space-y-0.5 text-xs text-[#1f1a17]">
                            {item.selectedOptions.map((opt) => (
                              <li
                                key={opt.optionValueId}
                                className="flex items-center justify-between text-[#685d54]"
                              >
                                <span>
                                  • {opt.optionName}: {opt.valueName}
                                </span>
                                {opt.priceDelta > 0 && (
                                  <span className="tabular-nums">
                                    +{formatBaht(opt.priceDelta)}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}

                        {item.specialInstructions && (
                          <p className="mt-2 rounded-lg bg-[#faf7f2] px-2.5 py-1.5 text-xs text-[#c84b31]">
                            คำขอพิเศษ: {item.specialInstructions}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between">
                          <div className="flex items-center rounded-xl border border-[#e8ded1] bg-[#faf7f2] p-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(item.key, item.quantity - 1)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white"
                              aria-label="ลดจำนวน"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-8 text-center text-sm font-bold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(item.key, item.quantity + 1)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white"
                              aria-label="เพิ่มจำนวน"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <span className="text-base font-bold text-[#c84b31] tabular-nums">
                            {formatBaht(prices.lineTotal)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Customer / Table Details */}
            <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]">
              <h2 className="text-base font-bold text-[#1f1a17]">
                ข้อมูลการสั่งอาหาร
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#685d54]">
                    หมายเลขโต๊ะ (Table)
                  </label>
                  <input
                    type="text"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder="เช่น 5 หรือ กลับบ้าน"
                    maxLength={20}
                    className="mt-1 h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 text-sm text-[#1f1a17] focus:border-[#c84b31] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#685d54]">
                    ชื่อผู้สั่ง (ไม่บังคับ)
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="เช่น คุณสมชาย"
                    maxLength={80}
                    className="mt-1 h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 text-sm text-[#1f1a17] focus:border-[#c84b31] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-3">
                <label className="block text-xs font-semibold text-[#685d54]">
                  หมายเหตุถึงร้าน (ไม่บังคับ)
                </label>
                <input
                  type="text"
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="เช่น ขอช้อนส้อม 2 ชุด, เสิร์ฟพร้อมกัน"
                  maxLength={200}
                  className="mt-1 h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 text-sm text-[#1f1a17] focus:border-[#c84b31] focus:bg-white focus:outline-none"
                />
              </div>
            </section>

            {/* Summary */}
            <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]">
              <div className="flex items-center justify-between text-sm text-[#685d54]">
                <span>จำนวนทั้งหมด</span>
                <span className="font-semibold tabular-nums">
                  {itemCount} รายการ
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-[#e8ded1] pt-3">
                <span className="text-base font-bold text-[#1f1a17]">
                  ยอดรวมสุทธิ
                </span>
                <span className="text-2xl font-bold text-[#c84b31] tabular-nums">
                  {formatBaht(total)}
                </span>
              </div>
            </section>

            {errorMessage && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                {errorMessage}
              </div>
            )}

            <div className="mobile-sticky-cta-bar fixed inset-x-0 bottom-0 z-40 border-t border-[#e8ded1] bg-white/95 px-4 py-3 backdrop-blur-md">
              <div className="mx-auto max-w-2xl">
                <button
                  type="submit"
                  id="submit-order-button"
                  disabled={submitting}
                  className="flex h-12 w-full items-center justify-between rounded-xl bg-[#2e6f40] px-5 text-sm font-bold text-white shadow-md transition hover:bg-[#245932] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? "กำลังส่งออเดอร์เข้าครัว..."
                      : "ยืนยันและส่งออเดอร์"}
                  </span>
                  <span className="flex items-center gap-1.5 text-base tabular-nums">
                    {formatBaht(total)}
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
