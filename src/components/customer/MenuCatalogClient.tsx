"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, MapPin, Search, X } from "lucide-react";
import {
  CUSTOMER_TEXT,
  localizeOptionalText,
  localizeText,
} from "@/lib/i18n";
import type { PublicMenuItemDTO, PublicMenuPayload } from "@/lib/menu-queries";
import { useLanguage } from "@/store/language-context";
import { useMenuCatalog } from "@/store/menu-context";
import { CustomerHeader } from "./CustomerHeader";
import { MenuCard } from "./MenuCard";
import { CartFloatingBar } from "./CartFloatingBar";
import { MenuCustomizerSheet } from "./MenuCustomizerSheet";

export function MenuCatalogClient({ data }: { data: PublicMenuPayload }) {
  const ctx = useMenuCatalog();
  const liveData = ctx?.menu ?? data;
  const { restaurant, categories, items } = liveData;
  const { locale } = useLanguage();
  const t = CUSTOMER_TEXT[locale];

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [activeItem, setActiveItem] = useState<PublicMenuItemDTO | null>(null);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  useEffect(() => {
    if (!addedToast) return;
    const timer = setTimeout(() => setAddedToast(null), 2000);
    return () => clearTimeout(timer);
  }, [addedToast]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const categoryById = useMemo(() => {
    const map = new Map<string, (typeof categories)[number]>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesCat =
        selectedCategoryId === "all" || item.categoryId === selectedCategoryId;
      if (!matchesCat) return false;
      if (!normalizedQuery) return true;
      return (
        item.name.toLowerCase().includes(normalizedQuery) ||
        (item.nameEn ?? "").toLowerCase().includes(normalizedQuery) ||
        (item.description ?? "").toLowerCase().includes(normalizedQuery) ||
        (item.descriptionEn ?? "").toLowerCase().includes(normalizedQuery)
      );
    });
  }, [items, selectedCategoryId, normalizedQuery]);

  const groupedCategories = useMemo(() => {
    return categories
      .filter(
        (cat) => selectedCategoryId === "all" || cat.id === selectedCategoryId,
      )
      .map((cat) => ({
        category: cat,
        items: filteredItems.filter((item) => item.categoryId === cat.id),
      }))
      .filter((group) => group.items.length > 0);
  }, [categories, filteredItems, selectedCategoryId]);

  const restaurantName = localizeText(restaurant.name, restaurant.nameEn, locale);
  const restaurantDescription = localizeOptionalText(
    restaurant.description,
    restaurant.descriptionEn,
    locale,
  );
  const restaurantAddress = localizeOptionalText(
    restaurant.address,
    restaurant.addressEn,
    locale,
  );
  const activeCategory = activeItem
    ? categoryById.get(activeItem.categoryId)
    : undefined;

  return (
    <div className="pb-28">
      <CustomerHeader restaurant={restaurant} />

      {addedToast && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
          <div className="flex items-center gap-2 rounded-full bg-[#1f1a17]/95 px-4 py-2 text-xs font-bold text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4 text-[#4ade80]" />
            <span>{t.addedToCartToast(addedToast)}</span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 pt-3">
        {(restaurantDescription || restaurantAddress) && (
          <div className="mb-3 space-y-1 px-0.5">
            {restaurantDescription && (
              <p className="text-xs leading-relaxed text-[#685d54]">
                {restaurantDescription}
              </p>
            )}
            {restaurantAddress && (
              <p className="flex items-center gap-1.5 text-xs text-[#685d54]/90">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#c84b31]" />
                <span>{restaurantAddress}</span>
              </p>
            )}
          </div>
        )}

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#685d54]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="h-10 w-full rounded-xl border border-[#e8ded1] bg-white pl-10 pr-10 text-sm text-[#1f1a17] placeholder:text-[#685d54]/65 focus:border-[#c84b31] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#685d54] hover:text-[#1f1a17]"
              aria-label={t.clearSearchAria}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Sticky Category Tabs */}
        <nav
          aria-label={t.categoriesNavAria}
          className="sticky top-[65px] z-20 -mx-4 mt-3 border-y border-[#e8ded1]/80 bg-[#faf7f2]/95 px-4 py-2.5 backdrop-blur-md"
        >
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition active:scale-[0.97] ${
                selectedCategoryId === "all"
                  ? "bg-[#1f1a17] text-white"
                  : "border border-[#e8ded1] bg-white text-[#1f1a17] hover:bg-[#f3ece1]"
              }`}
            >
              {t.allCategory} ({items.length})
            </button>
            {categories.map((cat) => {
              const count = items.filter((i) => i.categoryId === cat.id).length;
              const isActive = selectedCategoryId === cat.id;
              const catName = localizeText(cat.name, cat.nameEn, locale);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition active:scale-[0.97] ${
                    isActive
                      ? "bg-[#1f1a17] text-white"
                      : "border border-[#e8ded1] bg-white text-[#1f1a17] hover:bg-[#f3ece1]"
                  }`}
                >
                  {catName} ({count})
                </button>
              );
            })}
          </div>
        </nav>

        {/* Menu Sections */}
        {groupedCategories.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#e8ded1] bg-white p-8 text-center">
            <p className="text-base font-bold text-[#1f1a17]">
              {t.noSearchResultsTitle}
            </p>
            <p className="mt-1 text-xs text-[#685d54]">
              {t.noSearchResultsHint}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategoryId("all");
              }}
              className="mt-4 rounded-xl bg-[#c84b31] px-4 py-2 text-xs font-bold text-white"
            >
              {t.viewAllMenu}
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-7">
            {groupedCategories.map(({ category, items: catItems }) => {
              const catName = localizeText(
                category.name,
                category.nameEn,
                locale,
              );
              const catDescription = localizeOptionalText(
                category.description,
                category.descriptionEn,
                locale,
              );
              return (
                <section key={category.id} aria-labelledby={`cat-${category.id}`}>
                  <div className="mb-2.5 flex items-baseline justify-between gap-2">
                    <div>
                      <h2
                        id={`cat-${category.id}`}
                        className="text-base font-bold text-[#1f1a17]"
                      >
                        {catName}
                      </h2>
                      {catDescription && (
                        <p className="mt-0.5 text-xs text-[#685d54]">
                          {catDescription}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-xs font-medium text-[#685d54] tabular-nums">
                      {catItems.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                    {catItems.map((item) => (
                      <MenuCard
                        key={item.id}
                        slug={restaurant.slug}
                        item={item}
                        currencySymbol={restaurant.currencySymbol}
                        onSelect={setActiveItem}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* Footer with subtle Admin link */}
        <footer className="mt-10 border-t border-[#e8ded1] pt-5 text-center text-xs text-[#685d54]">
          <p className="font-medium text-[#1f1a17]/75">{restaurantName}</p>
          <Link
            href="/admin"
            prefetch={false}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#685d54]/75 hover:text-[#c84b31]"
          >
            <Lock className="h-3 w-3" />
            {t.adminLink}
          </Link>
        </footer>
      </main>

      {activeItem && (
        <MenuCustomizerSheet
          slug={restaurant.slug}
          item={activeItem}
          categoryName={activeCategory?.name}
          categoryNameEn={activeCategory?.nameEn}
          currencySymbol={restaurant.currencySymbol}
          onClose={() => setActiveItem(null)}
          onAdded={(itemName) => {
            setActiveItem(null);
            setAddedToast(itemName);
          }}
        />
      )}

      <CartFloatingBar
        slug={restaurant.slug}
        currencySymbol={restaurant.currencySymbol}
      />
    </div>
  );
}
