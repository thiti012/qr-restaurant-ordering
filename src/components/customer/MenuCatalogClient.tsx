"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Lock, MapPin, Search, X } from "lucide-react";
import type { PublicMenuItemDTO, PublicMenuPayload } from "@/lib/menu-queries";
import { useMenuCatalog } from "@/store/menu-context";
import { CustomerHeader } from "./CustomerHeader";
import { MenuCard } from "./MenuCard";
import { CartFloatingBar } from "./CartFloatingBar";
import { MenuCustomizerSheet } from "./MenuCustomizerSheet";

export function MenuCatalogClient({ data }: { data: PublicMenuPayload }) {
  const ctx = useMenuCatalog();
  const liveData = ctx?.menu ?? data;
  const { restaurant, categories, items } = liveData;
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

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name);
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
        (item.description ?? "").toLowerCase().includes(normalizedQuery)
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

  return (
    <div className="pb-28">
      <CustomerHeader restaurant={restaurant} />

      {addedToast && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
          <div className="flex items-center gap-2 rounded-full bg-[#1f1a17]/95 px-4 py-2 text-xs font-bold text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4 text-[#4ade80]" />
            <span>เพิ่ม &ldquo;{addedToast}&rdquo; ลงตะกร้าแล้ว</span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {/* Restaurant Welcome Banner */}
        <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-[0_2px_10px_rgba(31,26,23,0.03)]">
          <div className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#c84b31]">
                  เมนูอาหารออนไลน์ • สั่งอาหารผ่าน QR
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-[#1f1a17]">
                  ยินดีต้อนรับสู่ {restaurant.name}
                </h2>
              </div>
            </div>
            {restaurant.description && (
              <p className="text-xs leading-relaxed text-[#685d54]">
                {restaurant.description}
              </p>
            )}
            {restaurant.address && (
              <p className="flex items-center gap-1.5 text-xs text-[#685d54]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#c84b31]" />
                <span>{restaurant.address}</span>
              </p>
            )}
          </div>

          {/* Search Input */}
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#685d54]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาเมนู เช่น น้ำเงี้ยว, แกงเขียวหวาน, แคบหมู..."
              className="h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] pl-10 pr-10 text-sm text-[#1f1a17] placeholder:text-[#685d54]/70 focus:border-[#c84b31] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#685d54] hover:text-[#1f1a17]"
                aria-label="ล้างคำค้นหา"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>

        {/* Sticky Category Tabs */}
        <nav
          aria-label="หมวดหมู่อาหาร"
          className="sticky top-[65px] z-20 -mx-4 mt-4 border-y border-[#e8ded1]/80 bg-[#faf7f2]/95 px-4 py-2.5 backdrop-blur-md"
        >
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition active:scale-[0.97] ${
                selectedCategoryId === "all"
                  ? "bg-[#c84b31] text-white shadow-sm"
                  : "border border-[#e8ded1] bg-white text-[#1f1a17] hover:bg-[#f3ece1]"
              }`}
            >
              ทั้งหมด ({items.length})
            </button>
            {categories.map((cat) => {
              const count = items.filter((i) => i.categoryId === cat.id).length;
              const isActive = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition active:scale-[0.97] ${
                    isActive
                      ? "bg-[#c84b31] text-white shadow-sm"
                      : "border border-[#e8ded1] bg-white text-[#1f1a17] hover:bg-[#f3ece1]"
                  }`}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
          </div>
        </nav>

        {/* Menu Sections */}
        {groupedCategories.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#e8ded1] bg-white p-8 text-center">
            <p className="text-base font-bold text-[#1f1a17]">
              ไม่พบเมนูที่ตรงกับคำค้นหา
            </p>
            <p className="mt-1 text-xs text-[#685d54]">
              ลองล้างคำค้นหาหรือเลือกดูหมวดหมู่อื่น
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategoryId("all");
              }}
              className="mt-4 rounded-xl bg-[#c84b31] px-4 py-2 text-xs font-bold text-white"
            >
              ดูเมนูทั้งหมด
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-8">
            {groupedCategories.map(({ category, items: catItems }) => (
              <section key={category.id} aria-labelledby={`cat-${category.id}`}>
                <div className="mb-3 flex items-end justify-between gap-2">
                  <div>
                    <h2
                      id={`cat-${category.id}`}
                      className="text-lg font-bold text-[#1f1a17]"
                    >
                      {category.name}
                    </h2>
                    {category.description && (
                      <p className="mt-0.5 text-xs text-[#685d54]">
                        {category.description}
                      </p>
                    )}
                  </div>
                  <Link
                    href={`/r/${restaurant.slug}/category/${category.id}`}
                    prefetch={true}
                    className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[#c84b31] hover:underline"
                  >
                    ดูหมวดนี้
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
            ))}
          </div>
        )}

        {/* Footer with subtle Admin link */}
        <footer className="mt-12 border-t border-[#e8ded1] pt-6 text-center text-xs text-[#685d54]">
          <p>{restaurant.name} • สั่งอาหารง่าย สะดวก ปลอดภัย</p>
          <Link
            href="/admin"
            prefetch={false}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#685d54]/80 hover:text-[#c84b31]"
          >
            <Lock className="h-3 w-3" />
            สำหรับเจ้าของร้าน (Admin Dashboard)
          </Link>
        </footer>
      </main>

      {activeItem && (
        <MenuCustomizerSheet
          slug={restaurant.slug}
          item={activeItem}
          categoryName={categoryNameById.get(activeItem.categoryId)}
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
