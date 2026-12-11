import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicMenuBySlug } from "@/lib/menu-queries";
import { CustomerHeader } from "@/components/customer/CustomerHeader";
import { MenuCard } from "@/components/customer/MenuCard";
import { CartFloatingBar } from "@/components/customer/CartFloatingBar";

export const dynamic = "force-dynamic";

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string; categoryId: string }>;
}) {
  const { slug, categoryId } = await params;
  const data = await getPublicMenuBySlug(slug);
  if (!data) notFound();

  const category = data.categories.find((c) => c.id === categoryId);
  if (!category) notFound();

  const categoryItems = data.items.filter((i) => i.categoryId === category.id);

  return (
    <div className="pb-28">
      <CustomerHeader
        restaurant={data.restaurant}
        backHref={`/r/${slug}`}
        pageTitle={category.name}
      />

      <main className="mx-auto max-w-2xl px-4 pt-4">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-2">
          <Link
            href={`/r/${slug}`}
            className="shrink-0 rounded-full border border-[#e8ded1] bg-white px-4 py-2 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
          >
            เมนูทั้งหมด
          </Link>
          {data.categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/r/${slug}/category/${cat.id}`}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                cat.id === category.id
                  ? "bg-[#c84b31] text-white shadow-sm"
                  : "border border-[#e8ded1] bg-white text-[#1f1a17] hover:bg-[#f3ece1]"
              }`}
            >
              {cat.name}
            </Link>
          ))}
        </div>

        <div className="mt-4">
          <h2 className="text-xl font-bold text-[#1f1a17]">{category.name}</h2>
          {category.description && (
            <p className="mt-1 text-xs text-[#685d54]">{category.description}</p>
          )}
        </div>

        {categoryItems.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-[#e8ded1] bg-white p-8 text-center">
            <p className="text-sm font-semibold text-[#1f1a17]">
              ยังไม่มีรายการอาหารในหมวดหมู่นี้
            </p>
            <Link
              href={`/r/${slug}`}
              className="mt-4 inline-block rounded-xl bg-[#c84b31] px-4 py-2 text-xs font-bold text-white"
            >
              กลับหน้าเมนูหลัก
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {categoryItems.map((item) => (
              <MenuCard
                key={item.id}
                slug={slug}
                item={item}
                currencySymbol={data.restaurant.currencySymbol}
              />
            ))}
          </div>
        )}
      </main>

      <CartFloatingBar
        slug={slug}
        currencySymbol={data.restaurant.currencySymbol}
      />
    </div>
  );
}
