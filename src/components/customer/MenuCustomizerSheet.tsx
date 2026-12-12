"use client";

import { useEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import { CUSTOMER_TEXT, localizeText } from "@/lib/i18n";
import type { PublicMenuItemDTO } from "@/lib/menu-queries";
import { useLanguage } from "@/store/language-context";
import { FoodCustomizer } from "./FoodCustomizer";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function MenuCustomizerSheet({
  slug,
  item,
  categoryName,
  categoryNameEn,
  currencySymbol = "฿",
  onClose,
  onAdded,
}: {
  slug: string;
  item: PublicMenuItemDTO;
  categoryName?: string | null;
  categoryNameEn?: string | null;
  currencySymbol?: string;
  onClose: () => void;
  onAdded: (itemName: string) => void;
}) {
  const onCloseRef = useRef(onClose);
  const { locale } = useLanguage();
  const t = CUSTOMER_TEXT[locale];

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let poppedByBrowser = false;
    const sheetToken = `sheet-${item.id}-${Date.now()}`;
    window.history.pushState({ customizerSheet: sheetToken }, "");

    const handlePopState = () => {
      poppedByBrowser = true;
      onCloseRef.current();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("keydown", handleKeyDown);
      if (
        !poppedByBrowser &&
        window.history.state?.customizerSheet === sheetToken
      ) {
        window.history.back();
      }
    };
  }, [item.id]);

  const displayItemName = localizeText(item.name, item.nameEn, locale);
  const displayCategoryName = categoryName
    ? localizeText(categoryName, categoryNameEn, locale)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={displayItemName}
      className="fixed inset-0 z-50 overflow-y-auto bg-[#faf7f2]"
    >
      <header className="sticky top-0 z-30 border-b border-[#e8ded1] bg-[#faf7f2]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e8ded1] bg-white text-[#1f1a17] transition hover:bg-[#f3ece1] active:scale-[0.96]"
              aria-label={t.backToMenuAria}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight text-[#1f1a17]">
                {displayItemName}
              </h1>
              {displayCategoryName && (
                <p className="truncate text-xs text-[#685d54]">
                  {displayCategoryName}
                </p>
              )}
            </div>
          </div>

          <LanguageSwitcher compact />
        </div>
      </header>

      <FoodCustomizer
        slug={slug}
        item={item}
        categoryName={categoryName}
        categoryNameEn={categoryNameEn}
        currencySymbol={currencySymbol}
        onSuccess={() => onAdded(displayItemName)}
      />
    </div>
  );
}
