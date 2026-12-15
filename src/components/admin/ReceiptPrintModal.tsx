"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { localizeText } from "@/lib/i18n";
import type { OrderDTO } from "@/lib/order-types";
import { formatBaht } from "@/lib/pricing";
import { formatThaiDateTime } from "@/lib/time";

const emptySubscribe = () => () => {};

function ReceiptSlip({
  order,
  langMode,
}: {
  order: OrderDTO;
  langMode: "th" | "bilingual";
}) {
  const symbol = order.currencySymbol ?? "฿";
  const showEn = langMode === "bilingual";
  const restaurantNameEn = order.restaurantNameEn?.trim() || null;
  const restaurantAddressEn = order.restaurantAddressEn?.trim() || null;

  return (
    <div className="font-mono text-[12px] leading-snug text-black">
      {/* Store Header */}
      <div className="text-center">
        <p className="text-sm font-bold">
          {order.restaurantName || "ร้านอาหาร"}
        </p>
        {showEn && restaurantNameEn && (
          <p className="text-[11px] font-semibold">{restaurantNameEn}</p>
        )}
        {order.restaurantAddress && (
          <p className="mt-0.5 text-[10px]">{order.restaurantAddress}</p>
        )}
        {showEn &&
          restaurantAddressEn &&
          restaurantAddressEn !== order.restaurantAddress && (
            <p className="text-[10px]">{restaurantAddressEn}</p>
          )}
        {order.restaurantPhone && (
          <p className="text-[10px]">
            {showEn ? "Tel / โทร: " : "โทร: "}
            {order.restaurantPhone}
          </p>
        )}
      </div>

      <div className="my-2 border-t border-dashed border-black/70" />

      {/* Order Meta */}
      <div className="space-y-0.5 text-[11px]">
        <div className="flex justify-between">
          <span>{showEn ? "Order / เลขที่:" : "เลขออเดอร์:"}</span>
          <span className="font-bold">#{order.orderNumber}</span>
        </div>
        <div className="flex justify-between">
          <span>{showEn ? "Table / โต๊ะ:" : "โต๊ะ:"}</span>
          <span className="font-bold">
            {order.tableNumber || (showEn ? "-" : "-")}
          </span>
        </div>
        <div className="flex justify-between">
          <span>{showEn ? "Time / เวลา:" : "เวลา:"}</span>
          <span>{formatThaiDateTime(order.createdAt)}</span>
        </div>
        {order.customerName && (
          <div className="flex justify-between">
            <span>{showEn ? "Customer / ลูกค้า:" : "ลูกค้า:"}</span>
            <span>{order.customerName}</span>
          </div>
        )}
      </div>

      <div className="my-2 border-t border-dashed border-black/70" />

      {/* Items */}
      <div className="space-y-2">
        {order.items.map((item) => {
          const originalLineTotal = item.unitPriceSnapshot * item.quantity;
          const enItemName = showEn
            ? localizeText(item.itemNameSnapshot, item.itemNameEnSnapshot, "en")
            : null;
          const showEnItem =
            Boolean(showEn && enItemName && enItemName !== item.itemNameSnapshot);

          return (
            <div key={item.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {item.quantity}x {item.itemNameSnapshot}
                  </p>
                  {showEnItem && (
                    <p className="text-[10px] text-black/80">{enItemName}</p>
                  )}
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  {item.isComped ? (
                    <>
                      <span className="mr-1 text-[10px] line-through">
                        {formatBaht(originalLineTotal, symbol)}
                      </span>
                      <span className="font-bold">
                        {showEn ? "FREE" : "ฟรี"} ({formatBaht(0, symbol)})
                      </span>
                    </>
                  ) : (
                    <span className="font-semibold">
                      {formatBaht(item.lineTotal, symbol)}
                    </span>
                  )}
                </div>
              </div>

              {item.options.length > 0 && (
                <div className="pl-3 text-[10px] text-black/85">
                  {item.options.map((opt) => {
                    const enVal = showEn
                      ? localizeText(
                          opt.valueNameSnapshot,
                          opt.valueNameEnSnapshot,
                          "en",
                        )
                      : null;
                    const suffix =
                      enVal && enVal !== opt.valueNameSnapshot
                        ? ` (${enVal})`
                        : "";
                    return (
                      <p key={opt.id}>
                        + {opt.valueNameSnapshot}
                        {suffix}
                        {opt.priceDeltaSnapshot > 0
                          ? ` ${formatBaht(opt.priceDeltaSnapshot, symbol)}`
                          : ""}
                      </p>
                    );
                  })}
                </div>
              )}

              {item.specialInstructions && (
                <p className="pl-3 text-[10px]">
                  * {item.specialInstructions}
                </p>
              )}

              {item.isComped && item.compReason && (
                <p className="pl-3 text-[10px] font-semibold">
                  [{item.compReason}]
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="my-2 border-t border-dashed border-black/70" />

      {/* Totals */}
      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span>{showEn ? "Subtotal / รวมรายการ" : "รวมรายการ"}</span>
          <span className="tabular-nums">
            {formatBaht(order.subtotalAmount, symbol)}
          </span>
        </div>

        {order.discountAmount > 0 && (
          <div className="flex justify-between">
            <span>{showEn ? "Discount / ส่วนลด" : "ส่วนลด"}</span>
            <span className="tabular-nums">
              -{formatBaht(order.discountAmount, symbol)}
            </span>
          </div>
        )}

        <div className="flex justify-between border-t border-black pt-1 text-sm font-bold">
          <span>{showEn ? "TOTAL / ยอดสุทธิ" : "ยอดสุทธิ"}</span>
          <span className="tabular-nums">
            {formatBaht(order.totalAmount, symbol)}
          </span>
        </div>
      </div>

      {(order.adjustmentNote || order.customerNote) && (
        <>
          <div className="my-2 border-t border-dashed border-black/70" />
          <div className="space-y-0.5 text-[10px]">
            {order.customerNote && <p>หมายเหตุ: {order.customerNote}</p>}
            {order.adjustmentNote && <p>แก้ไขบิล: {order.adjustmentNote}</p>}
          </div>
        </>
      )}

      <div className="my-2 border-t border-dashed border-black/70" />

      <div className="text-center text-[11px]">
        <p className="font-semibold">ขอบคุณที่ใช้บริการ</p>
        {showEn && <p className="text-[10px]">Thank you for dining with us!</p>}
      </div>
    </div>
  );
}

export function ReceiptPrintModal({
  order,
  onClose,
}: {
  order: OrderDTO;
  onClose: () => void;
}) {
  const [langMode, setLangMode] = useState<"th" | "bilingual">("th");
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove("printing-receipt");
    };
    window.addEventListener("afterprint", cleanup);
    return () => {
      window.removeEventListener("afterprint", cleanup);
      cleanup();
    };
  }, []);

  const handlePrint = () => {
    document.body.classList.add("printing-receipt");
    window.print();
  };

  return (
    <>
      <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#e8ded1] bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#e8ded1] px-5 py-3.5">
            <div>
              <h2 className="text-base font-bold text-[#1f1a17]">
                ตัวอย่างใบเสร็จ (80mm)
              </h2>
              <p className="text-[11px] text-[#685d54]">
                ออเดอร์ #{order.orderNumber}
                {order.tableNumber ? ` • โต๊ะ ${order.tableNumber}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างใบเสร็จ"
              className="rounded-full p-1.5 text-[#685d54] hover:bg-[#f3ece1]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="border-b border-[#e8ded1] bg-[#faf7f2] px-5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#685d54]">
                ภาษาบนใบเสร็จ:
              </span>
              <div className="inline-flex rounded-xl border border-[#e8ded1] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setLangMode("th")}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                    langMode === "th"
                      ? "bg-[#1f1a17] text-white"
                      : "text-[#685d54] hover:text-[#1f1a17]"
                  }`}
                >
                  ภาษาไทย
                </button>
                <button
                  type="button"
                  onClick={() => setLangMode("bilingual")}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                    langMode === "bilingual"
                      ? "bg-[#1f1a17] text-white"
                      : "text-[#685d54] hover:text-[#1f1a17]"
                  }`}
                >
                  ไทย / English
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto bg-[#f3ece1]/70 p-4">
            <div className="mx-auto w-full max-w-[300px] rounded-xl border border-[#e8ded1] bg-white p-4 shadow-sm">
              <ReceiptSlip order={order} langMode={langMode} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#e8ded1] bg-white px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#e8ded1] bg-white px-4 py-2 text-xs font-bold text-[#685d54] hover:bg-[#f3ece1]"
            >
              ปิด
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f1a17] px-4 py-2 text-xs font-bold text-white hover:bg-[#332c28]"
            >
              <Printer className="h-4 w-4" />
              สั่งพิมพ์ใบเสร็จ (80mm)
            </button>
          </div>
        </div>
      </div>

      {isClient &&
        createPortal(
          <div id="receipt-print-portal" className="hidden">
            <ReceiptSlip order={order} langMode={langMode} />
          </div>,
          document.body,
        )}
    </>
  );
}
