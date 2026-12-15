"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Flame, Maximize2, Minus, Plus, Sparkles, Utensils } from "lucide-react";
import {
  CUSTOMER_TEXT,
  isQuickChipSelected,
  localizeOptionalText,
  localizeText,
  QUICK_SPECIAL_CHIPS,
  toggleQuickChipInText,
  type CustomerLocale,
} from "@/lib/i18n";
import type { PublicMenuItemDTO, PublicOptionDTO } from "@/lib/menu-queries";
import { calculateLineTotal, formatBaht } from "@/lib/pricing";
import type { CartSelectedOption } from "@/lib/cart";
import { useCart } from "@/store/cart-context";
import { useLanguage } from "@/store/language-context";

function getOptionBadgeLabel(
  option: PublicOptionDTO,
  locale: CustomerLocale,
): string {
  const t = CUSTOMER_TEXT[locale];
  if (option.isRequired) {
    return t.optionRequired;
  }
  if (option.selectionType === "multiple") {
    return option.maxSelect > 1
      ? t.optionUpTo(option.maxSelect)
      : t.optionMultiple;
  }
  return t.optionOptional;
}

function getOptionIcon(optionType: PublicOptionDTO["optionType"]) {
  if (optionType === "size")
    return <Maximize2 className="h-4 w-4 text-[#c84b31]" />;
  if (optionType === "spice") return <Flame className="h-4 w-4 text-[#c84b31]" />;
  if (optionType === "addon")
    return <Sparkles className="h-4 w-4 text-[#d9822b]" />;
  return <Utensils className="h-4 w-4 text-[#2e6f40]" />;
}

export function FoodCustomizer({
  slug,
  item,
  categoryName,
  categoryNameEn,
  currencySymbol = "฿",
  onSuccess,
}: {
  slug: string;
  item: PublicMenuItemDTO;
  categoryName?: string | null;
  categoryNameEn?: string | null;
  currencySymbol?: string;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const { addItem } = useCart();
  const { locale } = useLanguage();
  const t = CUSTOMER_TEXT[locale];

  // Initialize default selections for each option group
  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    for (const opt of item.options) {
      const defaults = opt.values.filter((v) => v.isDefault).map((v) => v.id);
      if (defaults.length > 0) {
        initial[opt.id] =
          opt.selectionType === "single" ? [defaults[0]] : defaults;
      } else if (opt.isRequired && opt.selectionType === "single" && opt.values[0]) {
        initial[opt.id] = [opt.values[0].id];
      } else {
        initial[opt.id] = [];
      }
    }
    return initial;
  });

  const [specialInstructions, setSpecialInstructions] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const selectedOptionDetails = useMemo<CartSelectedOption[]>(() => {
    const list: CartSelectedOption[] = [];
    for (const opt of item.options) {
      const ids = selectedMap[opt.id] ?? [];
      for (const id of ids) {
        const val = opt.values.find((v) => v.id === id);
        if (val) {
          list.push({
            optionId: opt.id,
            optionName: opt.name,
            optionNameEn: opt.nameEn,
            optionType: opt.optionType,
            optionValueId: val.id,
            valueName: val.name,
            valueNameEn: val.nameEn,
            priceDelta: val.priceDelta,
          });
        }
      }
    }
    return list;
  }, [item.options, selectedMap]);

  const pricing = useMemo(() => {
    return calculateLineTotal(
      item.basePrice,
      selectedOptionDetails.map((o) => o.priceDelta),
      quantity,
    );
  }, [item.basePrice, selectedOptionDetails, quantity]);

  const toggleOptionValue = (option: PublicOptionDTO, valueId: string) => {
    setValidationError(null);
    setSelectedMap((prev) => {
      const current = prev[option.id] ?? [];
      if (option.selectionType === "single") {
        // If not required and already selected, allow unselecting
        if (!option.isRequired && current[0] === valueId) {
          return { ...prev, [option.id]: [] };
        }
        return { ...prev, [option.id]: [valueId] };
      }

      // Multiple selection
      if (current.includes(valueId)) {
        return {
          ...prev,
          [option.id]: current.filter((id) => id !== valueId),
        };
      }
      if (option.maxSelect > 0 && current.length >= option.maxSelect) {
        const optDisplayName = localizeText(option.name, option.nameEn, locale);
        setValidationError(t.errOptionMax(optDisplayName, option.maxSelect));
        return prev;
      }
      return { ...prev, [option.id]: [...current, valueId] };
    });
  };

  const handleAddToCart = () => {
    if (!item.isAvailable) {
      setValidationError(t.errItemUnavailable);
      return;
    }

    for (const opt of item.options) {
      const pickedCount = (selectedMap[opt.id] ?? []).length;
      const requiredMin = opt.isRequired ? Math.max(1, opt.minSelect) : opt.minSelect;
      const optDisplayName = localizeText(opt.name, opt.nameEn, locale);
      if (pickedCount < requiredMin) {
        setValidationError(t.errOptionRequired(optDisplayName, requiredMin));
        return;
      }
      if (pickedCount > opt.maxSelect) {
        setValidationError(t.errOptionMax(optDisplayName, opt.maxSelect));
        return;
      }
    }

    addItem({
      menuItemId: item.id,
      itemName: item.name,
      itemNameEn: item.nameEn,
      imageUrl: item.imageUrl,
      basePrice: item.basePrice,
      quantity,
      selectedOptions: selectedOptionDetails,
      specialInstructions,
    });

    setAddedFeedback(true);
    if (onSuccess) {
      onSuccess();
      return;
    }
    router.push(`/r/${slug}`);
  };

  const displayName = localizeText(item.name, item.nameEn, locale);
  const displayDescription = localizeOptionalText(
    item.description,
    item.descriptionEn,
    locale,
  );
  const displayCategoryName = categoryName
    ? localizeText(categoryName, categoryNameEn, locale)
    : null;

  return (
    <div className="mx-auto max-w-2xl pb-36">
      {/* Large Food Hero Image */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f3ece1] sm:mt-4 sm:rounded-3xl">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={displayName}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-[#685d54]">
            {t.noImage}
          </div>
        )}
        {!item.isAvailable && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#1f1a17]/55">
            <span className="rounded-full bg-white px-5 py-2 text-sm font-bold text-[#1f1a17]">
              {t.soldOut}
            </span>
          </div>
        )}
      </div>

      {/* Item Info */}
      <div className="px-4 pt-4">
        <div className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]">
          {displayCategoryName && (
            <span className="inline-block rounded-full bg-[#f3ece1] px-3 py-1 text-[11px] font-semibold text-[#685d54]">
              {displayCategoryName}
            </span>
          )}
          <div className="mt-2 flex items-start justify-between gap-3">
            <h2 className="text-xl font-bold leading-snug text-[#1f1a17]">
              {displayName}
            </h2>
            <span className="shrink-0 text-xl font-bold text-[#c84b31] tabular-nums">
              {formatBaht(item.basePrice, currencySymbol)}
            </span>
          </div>
          {displayDescription && (
            <p className="mt-2 text-sm leading-relaxed text-[#685d54]">
              {displayDescription}
            </p>
          )}
        </div>

        {/* Customization Groups */}
        <div className="mt-4 space-y-4">
          {item.options.map((opt) => {
            const selectedIds = selectedMap[opt.id] ?? [];
            const optDisplayName = localizeText(opt.name, opt.nameEn, locale);
            return (
              <section
                key={opt.id}
                className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {getOptionIcon(opt.optionType)}
                    <h3 className="text-base font-bold text-[#1f1a17]">
                      {optDisplayName}
                    </h3>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      opt.isRequired
                        ? "bg-[#c84b31]/10 text-[#c84b31]"
                        : "bg-[#f3ece1] text-[#685d54]"
                    }`}
                  >
                    {getOptionBadgeLabel(opt, locale)}
                  </span>
                </div>

                <div className="mt-3 space-y-2">
                  {opt.values.map((val) => {
                    const isSelected = selectedIds.includes(val.id);
                    const valDisplayName = localizeText(
                      val.name,
                      val.nameEn,
                      locale,
                    );
                    return (
                      <button
                        key={val.id}
                        type="button"
                        onClick={() => toggleOptionValue(opt, val.id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition ${
                          isSelected
                            ? "border-[#c84b31] bg-[#c84b31]/5"
                            : "border-[#e8ded1] bg-[#faf7f2]/60 hover:bg-[#f3ece1]/60"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center border transition ${
                              opt.selectionType === "single"
                                ? "rounded-full"
                                : "rounded-md"
                            } ${
                              isSelected
                                ? "border-[#c84b31] bg-[#c84b31] text-white"
                                : "border-[#685d54]/40 bg-white"
                            }`}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <span className="text-sm font-medium text-[#1f1a17]">
                            {valDisplayName}
                          </span>
                        </div>

                        <span className="text-sm font-semibold text-[#685d54] tabular-nums">
                          {val.priceDelta > 0
                            ? `+${formatBaht(val.priceDelta, currencySymbol)}`
                            : t.free}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Special Instructions */}
          <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]">
            <h3 className="text-base font-bold text-[#1f1a17]">
              {t.specialRequestsTitle}
            </h3>
            <p className="mt-0.5 text-xs text-[#685d54]">
              {t.specialRequestsHint}
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_SPECIAL_CHIPS.map((chip) => {
                const active = isQuickChipSelected(specialInstructions, chip);
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() =>
                      setSpecialInstructions((prev) =>
                        toggleQuickChipInText(prev, chip, locale),
                      )
                    }
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#c84b31] text-white"
                        : "border border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17] hover:bg-[#f3ece1]"
                    }`}
                  >
                    {locale === "en" ? chip.en : chip.th}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={3}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              maxLength={300}
              placeholder={t.specialRequestsPlaceholder}
              className="mt-3 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 py-2.5 text-sm text-[#1f1a17] placeholder:text-[#685d54]/60 focus:border-[#c84b31] focus:bg-white focus:outline-none"
            />
          </section>
        </div>

        {validationError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            {validationError}
          </div>
        )}
      </div>

      {/* Sticky Bottom Add-to-Cart Bar */}
      <div className="mobile-sticky-cta-bar fixed inset-x-0 bottom-0 z-40 border-t border-[#e8ded1] bg-white/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div className="flex items-center rounded-xl border border-[#e8ded1] bg-[#faf7f2] p-1">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-[#1f1a17] transition hover:bg-white active:scale-[0.95]"
              aria-label={t.decreaseQtyAria}
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-8 text-center text-base font-bold tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-[#1f1a17] transition hover:bg-white active:scale-[0.95]"
              aria-label={t.increaseQtyAria}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            id="add-to-cart-button"
            disabled={!item.isAvailable || addedFeedback}
            onClick={handleAddToCart}
            className="flex h-12 flex-1 items-center justify-between rounded-xl bg-[#c84b31] px-4 text-sm font-bold text-white shadow-md transition hover:bg-[#ad3c24] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>
              {!item.isAvailable
                ? t.soldOut
                : addedFeedback
                  ? t.addedBtn
                  : t.addToCartBtn}
            </span>
            <span className="text-base tabular-nums">
              {formatBaht(pricing.lineTotal, currencySymbol)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
