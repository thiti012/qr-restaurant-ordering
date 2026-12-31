"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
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
      <div className="flex items-center gap-3.5 py-3.5 opacity-55">
        {showImage && (
          <div className="aspect-square h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#f2ece2] sm:h-26 sm:w-26">
            <img
              src={item.imageUrl!}
              alt={displayName}
              onError={() => setImgFailed(true)}
              decoding="async"
              loading="lazy"
              className="h-full w-full object-cover grayscale"
            />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-bold text-[#1e1a17]">
              {displayName}
            </h3>
            <span className="shrink-0 rounded bg-[#e8dfd3] px-1.5 py-0.5 text-[10px] font-semibold text-[#5f554c]">
              {t.soldOut}
            </span>
          </div>
          {displayDescription && (
            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#5f554c]">
              {displayDescription}
            </p>
          )}
        </div>

        <div className="shrink-0 text-right">
          <span className="text-[15px] font-semibold text-[#5f554c] tabular-nums">
            {formatBaht(item.basePrice, currencySymbol)}
          </span>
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
      className="group flex items-center gap-3.5 py-3.5 transition-colors hover:bg-[#faf7f2]/60 active:bg-[#f2ece2]/60"
    >
      {showImage && (
        <div className="aspect-square h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#f2ece2] sm:h-26 sm:w-26">
          <img
            src={item.imageUrl!}
            alt={displayName}
            onError={() => setImgFailed(true)}
            decoding="async"
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-bold leading-snug text-[#1e1a17] group-hover:text-[#9e2a2b] sm:text-base">
          {displayName}
        </h3>
        {displayDescription && (
          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#5f554c]">
            {displayDescription}
          </p>
        )}
        {hasOptions && (
          <p className="mt-1 text-[11px] font-medium text-[#5f554c]/85">
            {t.customizable}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <div className="text-right">
          <span className="text-[15px] font-bold text-[#9e2a2b] tabular-nums sm:text-base">
            {formatBaht(item.basePrice, currencySymbol)}
          </span>
          {hasOptions && (
            <span className="block text-[10px] leading-tight text-[#5f554c]">
              {t.startingFrom}
            </span>
          )}
        </div>
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e8dfd3] bg-[#faf7f2] text-[#9e2a2b] transition-colors group-hover:border-[#9e2a2b] group-hover:bg-[#9e2a2b] group-hover:text-white"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
        </span>
      </div>
    </Link>
  );
}
