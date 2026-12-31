"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Lock,
  MapPin,
  Phone,
  Search,
  Utensils,
  X,
} from "lucide-react";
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

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.categoryId, (counts.get(item.categoryId) ?? 0) + 1);
    }
    return counts;
  }, [items]);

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

  const mapQuery = encodeURIComponent(
    [restaurant.name, restaurant.address].filter(Boolean).join(" "),
  );
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;

  return (
    <div className="pb-28">
      <CustomerHeader restaurant={restaurant} />

      {addedToast && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
          <div className="flex items-center gap-2 rounded-full bg-[#1e1a17] px-4 py-2 text-xs font-bold text-white shadow-md">
            <CheckCircle2 className="h-4 w-4 text-[#4ade80]" />
            <span>{t.addedToCartToast(addedToast)}</span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 pt-3.5">
        {/* Above-the-Fold Storefront Intro & Quick Actions */}
        <section className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[#1e1a17] sm:text-2xl">
              {restaurantName}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2d6a4f]/10 px-2.5 py-1 text-xs font-semibold text-[#2d6a4f]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2d6a4f]" />
              {t.openNow}
            </span>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-[#5f554c] sm:text-sm">
            {restaurantDescription || t.bannerSubtitle}
          </p>

          {restaurantAddress && (
            <p className="mt-1 flex items-center gap-1 text-xs text-[#5f554c]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#9e2a2b]" />
              <span className="truncate">{restaurantAddress}</span>
            </p>
          )}

          {/* Thumb-friendly Primary Actions */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href="#menu-sections"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#9e2a2b] px-4 text-xs font-bold text-white transition-colors hover:bg-[#7f2021] active:scale-[0.98]"
            >
              <Utensils className="h-3.5 w-3.5" />
              {t.browseMenuAction}
            </a>
            {restaurant.phone && (
              <a
                href={`tel:${restaurant.phone.replace(/[^0-9+]/g, "")}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#e8dfd3] bg-white px-3.5 text-xs font-bold text-[#1e1a17] transition-colors hover:bg-[#f2ece2] active:scale-[0.98]"
              >
                <Phone className="h-3.5 w-3.5 text-[#9e2a2b]" />
                {t.callOrderAction}
              </a>
            )}
            <a
              href={mapHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#e8dfd3] bg-white px-3.5 text-xs font-bold text-[#1e1a17] transition-colors hover:bg-[#f2ece2] active:scale-[0.98]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#2d6a4f]" />
              {t.directionsAction}
            </a>
          </div>
        </section>

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5f554c]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="h-10 w-full rounded-xl border border-[#e8dfd3] bg-white pl-10 pr-10 text-sm text-[#1e1a17] placeholder:text-[#5f554c]/65 focus:border-[#9e2a2b] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5f554c] hover:text-[#1e1a17]"
              aria-label={t.clearSearchAria}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Sticky Category Tabs */}
        <nav
          aria-label={t.categoriesNavAria}
          className="sticky top-[61px] z-20 -mx-4 mt-3 border-y border-[#e8dfd3] bg-[#faf7f2] px-4 py-2"
        >
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={`min-h-[38px] shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors active:scale-[0.97] ${
                selectedCategoryId === "all"
                  ? "bg-[#9e2a2b] text-white"
                  : "border border-[#e8dfd3] bg-white text-[#1e1a17] hover:bg-[#f2ece2]"
              }`}
            >
              {t.allCategory} ({items.length})
            </button>
            {categories.map((cat) => {
              const count = categoryCounts.get(cat.id) ?? 0;
              const isActive = selectedCategoryId === cat.id;
              const catName = localizeText(cat.name, cat.nameEn, locale);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`min-h-[38px] shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors active:scale-[0.97] ${
                    isActive
                      ? "bg-[#9e2a2b] text-white"
                      : "border border-[#e8dfd3] bg-white text-[#1e1a17] hover:bg-[#f2ece2]"
                  }`}
                >
                  {catName} ({count})
                </button>
              );
            })}
          </div>
        </nav>

        {/* Menu Sections */}
        <div id="menu-sections">
          {groupedCategories.length === 0 ? (
            <div className="mt-8 rounded-xl border border-[#e8dfd3] bg-white p-8 text-center">
              <p className="text-base font-bold text-[#1e1a17]">
                {t.noSearchResultsTitle}
              </p>
              <p className="mt-1 text-xs text-[#5f554c]">
                {t.noSearchResultsHint}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategoryId("all");
                }}
                className="mt-4 rounded-xl bg-[#9e2a2b] px-4 py-2 text-xs font-bold text-white"
              >
                {t.viewAllMenu}
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-6">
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
                    <div className="mb-2 flex items-baseline justify-between gap-2 px-0.5">
                      <div>
                        <h2
                          id={`cat-${category.id}`}
                          className="text-base font-bold text-[#1e1a17] sm:text-lg"
                        >
                          {catName}
                        </h2>
                        {catDescription && (
                          <p className="mt-0.5 text-xs text-[#5f554c]">
                            {catDescription}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-xs font-medium text-[#5f554c] tabular-nums">
                        {catItems.length}
                      </span>
                    </div>

                    <div className="divide-y divide-[#e8dfd3] rounded-2xl border border-[#e8dfd3] bg-white px-3.5">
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
        </div>

        {/* Footer with subtle Admin link */}
        <footer className="mt-10 border-t border-[#e8dfd3] pt-5 text-center text-xs text-[#5f554c]">
          <p className="font-medium text-[#1e1a17]/80">{restaurantName}</p>
          <Link
            href="/admin"
            prefetch={false}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#5f554c]/80 hover:text-[#9e2a2b]"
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
