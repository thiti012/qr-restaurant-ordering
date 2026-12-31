"use client";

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

  const displayName = localizeText(item.name, item.nameEn, locale);
  const displayDescription = localizeOptionalText(
    item.description,
    item.descriptionEn,
    locale,
  );

  if (!item.isAvailable) {
    return (
      <div className="flex items-center justify-between gap-3.5 rounded-xl border border-[#e8ded1]/80 bg-white/60 p-3.5 opacity-60">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-bold text-[#1f1a17]">
              {displayName}
            </h3>
            <span className="shrink-0 rounded bg-[#e8ded1] px-1.5 py-0.5 text-[10px] font-semibold text-[#685d54]">
              {t.soldOut}
            </span>
          </div>
          {displayDescription && (
            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#685d54]">
              {displayDescription}
            </p>
          )}
          <p className="mt-2 text-sm font-semibold text-[#685d54] tabular-nums">
            {formatBaht(item.basePrice, currencySymbol)}
          </p>
        </div>

        {item.imageUrl ? (
          <div className="relative h-22 w-22 shrink-0 overflow-hidden rounded-lg bg-[#f3ece1]">
            <img
              src={item.imageUrl}
              alt={displayName}
              className="h-full w-full object-cover grayscale"
              loading="lazy"
            />
          </div>
        ) : null}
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
      className="group flex items-stretch justify-between gap-3.5 rounded-xl border border-[#e8ded1] bg-white p-3.5 transition hover:border-[#c84b31]/50 hover:shadow-[0_2px_12px_rgba(31,26,23,0.06)] active:scale-[0.99]"
    >
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <h3 className="text-[15px] font-bold leading-snug text-[#1f1a17] group-hover:text-[#c84b31]">
            {displayName}
          </h3>
          {displayDescription && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#685d54]">
              {displayDescription}
            </p>
          )}
        </div>

        <div className="mt-2.5 flex items-baseline gap-1.5">
          <span className="text-[15px] font-bold text-[#c84b31] tabular-nums">
            {formatBaht(item.basePrice, currencySymbol)}
          </span>
          {hasOptions && (
            <span className="text-[11px] text-[#685d54]">
              {t.startingFrom}
            </span>
          )}
        </div>
      </div>

      {item.imageUrl ? (
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-[#f3ece1]">
          <img
            src={item.imageUrl}
            alt={displayName}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
            loading="lazy"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#c84b31] shadow-sm ring-1 ring-black/5 transition group-hover:bg-[#c84b31] group-hover:text-white"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
          </span>
        </div>
      ) : (
        <div className="flex shrink-0 items-end">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf7f2] text-[#c84b31] ring-1 ring-[#e8ded1] transition group-hover:bg-[#c84b31] group-hover:text-white group-hover:ring-[#c84b31]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
          </span>
        </div>
      )}
    </Link>
  );
}
