"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import {
  CUSTOMER_TEXT,
  localizeOptionalText,
  localizeText,
} from "@/lib/i18n";
import type { PublicMenuPayload, PublicMenuItemDTO } from "@/lib/menu-queries";
import { useLanguage } from "@/store/language-context";
import { useMenuCatalog } from "@/store/menu-context";
import { CustomerHeader } from "./CustomerHeader";
import { MenuCard } from "./MenuCard";
import { CartFloatingBar } from "./CartFloatingBar";
import { MenuCustomizerSheet } from "./MenuCustomizerSheet";

export function CategoryDetailClient({
  slug,
  categoryId,
  initialData,
}: {
  slug: string;
  categoryId: string;
  initialData: PublicMenuPayload;
}) {
  const ctx = useMenuCatalog();
  const data = ctx?.menu ?? initialData;
  const { locale } = useLanguage();
  const t = CUSTOMER_TEXT[locale];

  const [activeItem, setActiveItem] = useState<PublicMenuItemDTO | null>(null);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const category =
    data.categories.find((c) => c.id === categoryId) ??
    initialData.categories.find((c) => c.id === categoryId);

  const categoryItems = category
    ? data.items.filter((i) => i.categoryId === category.id)
    : [];

  useEffect(() => {
    if (!addedToast) return;
    const timer = setTimeout(() => setAddedToast(null), 2000);
    return () => clearTimeout(timer);
  }, [addedToast]);

  const categoryTitle = category
    ? localizeText(category.name, category.nameEn, locale)
    : t.defaultCategoryTitle;
  const categoryDesc = category
    ? localizeOptionalText(category.description, category.descriptionEn, locale)
    : null;

  return (
    <div className="pb-28">
      <CustomerHeader
        restaurant={data.restaurant}
        backHref={`/r/${slug}`}
        pageTitle={category?.name ?? t.defaultCategoryTitle}
        pageTitleEn={category?.nameEn ?? t.defaultCategoryTitle}
      />

      {addedToast && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
          <div className="flex items-center gap-2 rounded-full bg-[#1f1a17]/95 px-4 py-2 text-xs font-bold text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4 text-[#4ade80]" />
            <span>{t.addedToCartToast(addedToast)}</span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 pt-4">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-2">
          <Link
            href={`/r/${slug}`}
            prefetch={true}
            className="shrink-0 rounded-full border border-[#e8ded1] bg-white px-4 py-2 text-xs font-bold text-[#1f1a17] transition hover:bg-[#f3ece1] active:scale-[0.97]"
          >
            {t.allMenuTab}
          </Link>
          {data.categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/r/${slug}/category/${cat.id}`}
              prefetch={true}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition active:scale-[0.97] ${
                cat.id === categoryId
                  ? "bg-[#c84b31] text-white shadow-sm"
                  : "border border-[#e8ded1] bg-white text-[#1f1a17] hover:bg-[#f3ece1]"
              }`}
            >
              {localizeText(cat.name, cat.nameEn, locale)}
            </Link>
          ))}
        </div>

        <div className="mt-4">
          <h2 className="text-xl font-bold text-[#1f1a17]">{categoryTitle}</h2>
          {categoryDesc && (
            <p className="mt-1 text-xs text-[#685d54]">{categoryDesc}</p>
          )}
        </div>

        {categoryItems.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-[#e8ded1] bg-white p-8 text-center">
            <p className="text-sm font-semibold text-[#1f1a17]">
              {t.emptyCategoryTitle}
            </p>
            <Link
              href={`/r/${slug}`}
              prefetch={true}
              className="mt-4 inline-block rounded-xl bg-[#c84b31] px-4 py-2 text-xs font-bold text-white"
            >
              {t.backToMainMenu}
            </Link>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#e8dfd3] rounded-2xl border border-[#e8dfd3] bg-white px-3.5">
            {categoryItems.map((item) => (
              <MenuCard
                key={item.id}
                slug={slug}
                item={item}
                currencySymbol={data.restaurant.currencySymbol}
                onSelect={setActiveItem}
              />
            ))}
          </div>
        )}
      </main>

      {activeItem && (
        <MenuCustomizerSheet
          slug={slug}
          item={activeItem}
          categoryName={category?.name}
          categoryNameEn={category?.nameEn}
          currencySymbol={data.restaurant.currencySymbol}
          onClose={() => setActiveItem(null)}
          onAdded={(itemName) => {
            setActiveItem(null);
            setAddedToast(itemName);
          }}
        />
      )}

      <CartFloatingBar
        slug={slug}
        currencySymbol={data.restaurant.currencySymbol}
      />
    </div>
  );
}
