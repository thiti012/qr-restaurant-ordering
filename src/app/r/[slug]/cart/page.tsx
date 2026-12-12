"use client";

import { useMemo, useState } from "react";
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
import { LanguageSwitcher } from "@/components/customer/LanguageSwitcher";
import {
  CUSTOMER_TEXT,
  localizeText,
  translatePublicApiError,
} from "@/lib/i18n";
import { getCartLinePrices } from "@/lib/cart";
import { formatBaht } from "@/lib/pricing";
import { useCart } from "@/store/cart-context";
import { useLanguage } from "@/store/language-context";
import { useMenuCatalog } from "@/store/menu-context";
import { cacheOrder } from "@/store/order-cache";

export default function ShoppingCartPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params.slug;
  const menuCtx = useMenuCatalog();
  const { locale } = useLanguage();
  const t = CUSTOMER_TEXT[locale];
  const currencySymbol = menuCtx?.menu.restaurant.currencySymbol ?? "฿";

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

  const menuItemById = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<typeof menuCtx>["menu"]["items"][number]
    >();
    if (menuCtx?.menu?.items) {
      for (const item of menuCtx.menu.items) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [menuCtx]);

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
          payload.error
            ? translatePublicApiError(payload.error, locale)
            : t.submitFailedFallback,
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
      setErrorMessage(t.networkError);
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf7f2] pb-32">
      <header className="sticky top-0 z-30 border-b border-[#e8ded1] bg-[#faf7f2]/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Link
              href={`/r/${slug}`}
              prefetch={true}
              className="shrink-0 rounded-full border border-[#e8ded1] bg-white px-3 py-2 text-xs font-bold text-[#1f1a17] transition hover:bg-[#f3ece1] active:scale-[0.96] sm:px-3.5"
            >
              {t.backToMenuBtn}
            </Link>
            <h1 className="truncate text-base font-bold text-[#1f1a17] sm:text-lg">
              {t.cartTitle}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher compact />
            {items.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-semibold text-[#685d54] hover:text-red-600"
              >
                {t.clearCartBtn}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {!hydrated ? (
          <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
            {t.loadingCart}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f3ece1] text-[#c84b31]">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#1f1a17]">
              {t.emptyCartTitle}
            </h2>
            <p className="mt-1 text-xs text-[#685d54]">
              {t.emptyCartSubtitle}
            </p>
            <Link
              href={`/r/${slug}`}
              prefetch={true}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#c84b31] px-5 py-3 text-sm font-bold text-white hover:bg-[#ad3c24] active:scale-[0.98]"
            >
              <UtensilsCrossed className="h-4 w-4" />
              {t.browseMenuBtn}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="space-y-4">
            {/* Cart Items List */}
            <section className="space-y-3">
              {items.map((item) => {
                const prices = getCartLinePrices(item);
                const liveMenuItem = menuItemById.get(item.menuItemId);
                const displayItemName = localizeText(
                  item.itemName,
                  liveMenuItem?.nameEn ?? item.itemNameEn,
                  locale,
                );
                return (
                  <div
                    key={item.key}
                    className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]"
                  >
                    <div className="flex gap-3">
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={displayItemName}
                          className="h-20 w-20 shrink-0 rounded-xl bg-[#f3ece1] object-cover"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-bold text-[#1f1a17]">
                            {displayItemName}
                          </h3>
                          <button
                            type="button"
                            onClick={() => removeItem(item.key)}
                            className="rounded-lg p-1 text-[#685d54] hover:bg-red-50 hover:text-red-600"
                            aria-label={t.removeItemAria(displayItemName)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <p className="text-xs text-[#685d54] tabular-nums">
                          {t.basePriceLabel} {formatBaht(prices.basePrice, currencySymbol)}
                          {prices.optionsTotal > 0
                            ? ` + ${t.optionsPlusLabel} ${formatBaht(prices.optionsTotal, currencySymbol)}`
                            : ""}
                        </p>

                        {item.selectedOptions.length > 0 && (
                          <ul className="mt-2 space-y-0.5 text-xs text-[#1f1a17]">
                            {item.selectedOptions.map((opt) => {
                              const liveOptGroup = liveMenuItem?.options.find(
                                (g) => g.id === opt.optionId,
                              );
                              const liveOptValue = liveOptGroup?.values.find(
                                (v) => v.id === opt.optionValueId,
                              );
                              const optLabel = localizeText(
                                opt.optionName,
                                liveOptGroup?.nameEn ?? opt.optionNameEn,
                                locale,
                              );
                              const valLabel = localizeText(
                                opt.valueName,
                                liveOptValue?.nameEn ?? opt.valueNameEn,
                                locale,
                              );
                              return (
                                <li
                                  key={opt.optionValueId}
                                  className="flex items-center justify-between text-[#685d54]"
                                >
                                  <span>
                                    • {optLabel}: {valLabel}
                                  </span>
                                  {opt.priceDelta > 0 && (
                                    <span className="tabular-nums">
                                      +{formatBaht(opt.priceDelta, currencySymbol)}
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        {item.specialInstructions && (
                          <p className="mt-2 rounded-lg bg-[#faf7f2] px-2.5 py-1.5 text-xs text-[#c84b31]">
                            {t.specialLabel}: {item.specialInstructions}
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
                              aria-label={t.decreaseQtyAria}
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
                              aria-label={t.increaseQtyAria}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <span className="text-base font-bold text-[#c84b31] tabular-nums">
                            {formatBaht(prices.lineTotal, currencySymbol)}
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
                {t.orderDetailsTitle}
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#685d54]">
                    {t.tableNumberLabel}
                  </label>
                  <input
                    type="text"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder={t.tableNumberPlaceholder}
                    maxLength={20}
                    className="mt-1 h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 text-sm text-[#1f1a17] focus:border-[#c84b31] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#685d54]">
                    {t.customerNameLabel}
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t.customerNamePlaceholder}
                    maxLength={80}
                    className="mt-1 h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 text-sm text-[#1f1a17] focus:border-[#c84b31] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-3">
                <label className="block text-xs font-semibold text-[#685d54]">
                  {t.customerNoteLabel}
                </label>
                <input
                  type="text"
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder={t.customerNotePlaceholder}
                  maxLength={200}
                  className="mt-1 h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 text-sm text-[#1f1a17] focus:border-[#c84b31] focus:bg-white focus:outline-none"
                />
              </div>
            </section>

            {/* Summary */}
            <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]">
              <div className="flex items-center justify-between text-sm text-[#685d54]">
                <span>{t.totalItemsLabel}</span>
                <span className="font-semibold tabular-nums">
                  {t.itemsCount(itemCount)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-[#e8ded1] pt-3">
                <span className="text-base font-bold text-[#1f1a17]">
                  {t.netTotalLabel}
                </span>
                <span className="text-2xl font-bold text-[#c84b31] tabular-nums">
                  {formatBaht(total, currencySymbol)}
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
                    {submitting ? t.submittingOrder : t.confirmOrderBtn}
                  </span>
                  <span className="flex items-center gap-1.5 text-base tabular-nums">
                    {formatBaht(total, currencySymbol)}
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
