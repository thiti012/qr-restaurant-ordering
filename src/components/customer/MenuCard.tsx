"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, UtensilsCrossed } from "lucide-react";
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
  const [imgFailed, setImgFailed] = useState(false);

  const displayName = localizeText(item.name, item.nameEn, locale);
  const displayDescription = localizeOptionalText(
    item.description,
    item.descriptionEn,
    locale,
  );
  const showImage = Boolean(item.imageUrl) && !imgFailed;

  if (!item.isAvailable) {
    return (
      <div className="flex flex-col overflow-hidden rounded-2xl border border-[#e8ded1]/80 bg-white/70 opacity-70">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f3ece1]">
          {showImage ? (
            <img
              src={item.imageUrl!}
              alt={displayName}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover grayscale"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#685d54]/35">
              <UtensilsCrossed className="h-7 w-7" />
            </div>
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-[#1f1a17]/35">
            <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[#1f1a17] shadow-sm">
              {t.soldOut}
            </span>
          </div>
        </div>
        <div className="flex flex-1 flex-col justify-between p-3">
          <h3 className="line-clamp-2 text-sm font-bold leading-snug text-[#1f1a17] sm:text-[15px]">
            {displayName}
          </h3>
          <p className="mt-1.5 text-sm font-semibold text-[#685d54] tabular-nums">
            {formatBaht(item.basePrice, currencySymbol)}
          </p>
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
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#e8ded1] bg-white shadow-[0_1px_8px_rgba(31,26,23,0.04)] transition hover:border-[#c84b31]/50 hover:shadow-[0_6px_18px_rgba(31,26,23,0.08)] active:scale-[0.98]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f3ece1]">
        {showImage ? (
          <img
            src={item.imageUrl!}
            alt={displayName}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#685d54]/35">
            <UtensilsCrossed className="h-7 w-7" />
          </div>
        )}

        <span
          aria-hidden="true"
          className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#c84b31] shadow-md ring-1 ring-black/5 transition group-hover:bg-[#c84b31] group-hover:text-white"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-3">
        <div>
          <h3 className="line-clamp-2 text-sm font-bold leading-snug text-[#1f1a17] group-hover:text-[#c84b31] sm:text-[15px]">
            {displayName}
          </h3>
          {displayDescription && (
            <p className="mt-1 line-clamp-1 text-[11px] leading-relaxed text-[#685d54] sm:text-xs">
              {displayDescription}
            </p>
          )}
        </div>

        <div className="mt-2 flex items-baseline gap-1">
          <span className="text-[15px] font-bold text-[#c84b31] tabular-nums sm:text-base">
            {formatBaht(item.basePrice, currencySymbol)}
          </span>
          {hasOptions && (
            <span className="text-[11px] text-[#685d54]">
              {t.startingFrom}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
