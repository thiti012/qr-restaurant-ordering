"use client";

import Link from "next/link";
import { Plus, SlidersHorizontal } from "lucide-react";
import {
  CUSTOMER_TEXT,
  localizeOptionalText,
  localizeText,
} from "@/lib/i18n";
import { formatBaht } from "@/lib/pricing";
import type { PublicMenuItemDTO } from "@/lib/menu-queries";
import { useLanguage } from "@/store/language-context";

export function MenuCard({
  slug,
  item,
  currencySymbol = "฿",
  onSelect,
}: {
  slug: string;
  item: PublicMenuItemDTO;
  currencySymbol?: string;
  onSelect?: (item: PublicMenuItemDTO) => void;
}) {
  const { locale } = useLanguage();
  const t = CUSTOMER_TEXT[locale];
  const hasOptions = item.options.length > 0;

  const displayName = localizeText(item.name, item.nameEn, locale);
  const displayDescription = localizeOptionalText(
    item.description,
    item.descriptionEn,
    locale,
  );

  if (!item.isAvailable) {
    return (
      <div className="flex flex-col overflow-hidden rounded-2xl border border-[#e8ded1] bg-white/75 opacity-75">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f3ece1]">
          {item.imageUrl ? (
            <img
              src={item.imageUrl}
              alt={displayName}
              className="h-full w-full object-cover grayscale"
              loading="lazy"
            />
          ) : null}
          <div className="absolute inset-0 flex items-center justify-center bg-[#1f1a17]/45">
            <span className="rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-bold text-[#1f1a17] shadow-sm">
              {t.soldOut}
            </span>
          </div>
        </div>
        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <h3 className="text-base font-bold text-[#1f1a17]">{displayName}</h3>
            {displayDescription && (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#685d54]">
                {displayDescription}
              </p>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-base font-bold text-[#685d54] tabular-nums">
              {formatBaht(item.basePrice, currencySymbol)}
            </span>
            <span className="text-xs font-medium text-[#685d54]">
              {t.unavailable}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Link
      href={`/r/${slug}/menu/${item.id}`}
      prefetch={false}
      onClick={(e) => {
        if (
          onSelect &&
          e.button === 0 &&
          !e.metaKey &&
          !e.ctrlKey &&
          !e.shiftKey &&
          !e.altKey
        ) {
          e.preventDefault();
          onSelect(item);
        }
      }}
      data-testid={`menu-card-${item.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#e8ded1] bg-white shadow-[0_2px_10px_rgba(31,26,23,0.04)] transition hover:border-[#c84b31]/50 hover:shadow-[0_6px_20px_rgba(31,26,23,0.08)] active:scale-[0.99]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f3ece1]">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={displayName}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-[#685d54]">
            {t.noImage}
          </div>
        )}

        {hasOptions && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#1f1a17]/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            <SlidersHorizontal className="h-3 w-3" />
            {t.customizable}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <h3 className="text-base font-bold leading-snug text-[#1f1a17] group-hover:text-[#c84b31]">
            {displayName}
          </h3>
          {displayDescription && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#685d54]">
              {displayDescription}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div>
            <span className="text-lg font-bold text-[#c84b31] tabular-nums">
              {formatBaht(item.basePrice, currencySymbol)}
            </span>
            {hasOptions && (
              <span className="ml-1 text-[11px] text-[#685d54]">
                {t.startingFrom}
              </span>
            )}
          </div>

          <span className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#c84b31] px-3 text-xs font-bold text-white transition group-hover:bg-[#ad3c24]">
            <Plus className="h-3.5 w-3.5" />
            {t.orderNow}
          </span>
        </div>
      </div>
    </Link>
  );
}
