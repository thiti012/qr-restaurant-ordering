import { notFound } from "next/navigation";
import { getCachedPublicMenuBySlug } from "@/lib/menu-queries";
import { MenuCatalogClient } from "@/components/customer/MenuCatalogClient";

export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

export default async function RestaurantMenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCachedPublicMenuBySlug(slug);

  if (!data) {
    notFound();
  }

  return <MenuCatalogClient data={data} />;
}
