"use client";

import Link from "next/link";
import { ShoppingBag, ChevronRight } from "lucide-react";
import { CUSTOMER_TEXT } from "@/lib/i18n";
import { formatBaht } from "@/lib/pricing";
import { useCart } from "@/store/cart-context";
import { useLanguage } from "@/store/language-context";

export function CartFloatingBar({
  slug,
  currencySymbol = "฿",
}: {
  slug: string;
  currencySymbol?: string;
}) {
  const { itemCount, total, hydrated } = useCart();
  const { locale } = useLanguage();
  const t = CUSTOMER_TEXT[locale];

  if (!hydrated || itemCount === 0) return null;

  return (
    <div className="mobile-sticky-cta-bar fixed inset-x-0 bottom-0 z-40 border-t border-[#e8ded1] bg-[#faf7f2]/95 px-4 py-3 backdrop-blur-md">
      <div className="mx-auto max-w-2xl">
        <Link
          href={`/r/${slug}/cart`}
          prefetch={true}
          id="floating-cart-button"
          className="flex items-center justify-between rounded-2xl bg-[#c84b31] px-4 py-3.5 text-white shadow-lg transition hover:bg-[#ad3c24] active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold leading-none">
                {t.viewCartWithCount(itemCount)}
              </p>
              <p className="mt-1 text-xs text-white/85">
                {t.reviewAndOrder}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-lg font-bold tabular-nums">
              {formatBaht(total, currencySymbol)}
            </span>
            <ChevronRight className="h-5 w-5" />
          </div>
        </Link>
      </div>
    </div>
  );
}
