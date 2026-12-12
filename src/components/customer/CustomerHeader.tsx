"use client";

import Link from "next/link";
import { ArrowLeft, ClipboardList, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { useCart } from "@/store/cart-context";
import type { PublicRestaurantDTO } from "@/lib/menu-queries";

export function CustomerHeader({
  restaurant,
  backHref,
  pageTitle,
}: {
  restaurant: PublicRestaurantDTO;
  backHref?: string;
  pageTitle?: string;
}) {
  const { itemCount, tableNumber, recentOrders } = useCart();

  return (
    <header className="sticky top-0 z-30 border-b border-[#e8ded1] bg-[#faf7f2]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {backHref ? (
            <Link
              href={backHref}
              prefetch={true}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e8ded1] bg-white text-[#1f1a17] transition hover:bg-[#f3ece1] active:scale-[0.95]"
              aria-label="ย้อนกลับ"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
          ) : restaurant.logoUrl ? (
            <img
              src={restaurant.logoUrl}
              alt={restaurant.name}
              className="h-11 w-11 shrink-0 rounded-xl border border-[#e8ded1] object-cover bg-white"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#c84b31] text-white shadow-sm">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
          )}

          <div className="min-w-0">
            <h1 className="truncate text-base font-bold leading-tight text-[#1f1a17]">
              {pageTitle ?? restaurant.name}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#685d54]">
              {pageTitle ? (
                <span className="truncate">{restaurant.name}</span>
              ) : (
                restaurant.phone && <span>โทร {restaurant.phone}</span>
              )}
              {tableNumber ? (
                <span className="inline-flex items-center rounded-full bg-[#2e6f40]/10 px-2 py-0.5 font-semibold text-[#2e6f40]">
                  โต๊ะ {tableNumber}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={`/r/${restaurant.slug}/orders`}
            prefetch={true}
            className="relative flex h-10 items-center gap-1.5 rounded-full border border-[#e8ded1] bg-white px-3 text-xs font-semibold text-[#1f1a17] transition hover:bg-[#f3ece1] active:scale-[0.97]"
            aria-label="ประวัติและสถานะออเดอร์"
          >
            <ClipboardList className="h-4 w-4 text-[#c84b31]" />
            <span className="hidden sm:inline">ออเดอร์</span>
            {recentOrders.length > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c84b31]/15 px-1 text-[10px] font-bold text-[#c84b31] tabular-nums">
                {recentOrders.length}
              </span>
            )}
          </Link>

          <Link
            href={`/r/${restaurant.slug}/cart`}
            prefetch={true}
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#c84b31] text-white shadow-sm transition hover:bg-[#ad3c24] active:scale-[0.95]"
            aria-label="ตะกร้าสินค้า"
          >
            <ShoppingBag className="h-4 w-4" />
            {itemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#faf7f2] bg-[#1f1a17] px-1 text-[10px] font-bold text-white tabular-nums">
                {itemCount}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
