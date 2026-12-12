import { notFound } from "next/navigation";
import { getCachedPublicMenuItemById } from "@/lib/menu-queries";
import { CustomerHeader } from "@/components/customer/CustomerHeader";
import { FoodCustomizer } from "@/components/customer/FoodCustomizer";

export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

export default async function MenuItemDetailPage({
  params,
}: {
  params: Promise<{ slug: string; itemId: string }>;
}) {
  const { slug, itemId } = await params;
  const data = await getCachedPublicMenuItemById(slug, itemId);

  if (!data) {
    notFound();
  }

  return (
    <div>
      <CustomerHeader
        restaurant={data.restaurant}
        backHref={`/r/${slug}`}
        pageTitle={data.item.name}
      />
      <FoodCustomizer
        slug={slug}
        item={data.item}
        categoryName={data.category?.name}
        currencySymbol={data.restaurant.currencySymbol}
      />
    </div>
  );
}
