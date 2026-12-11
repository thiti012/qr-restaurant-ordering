import { notFound } from "next/navigation";
import { getPublicMenuBySlug } from "@/lib/menu-queries";
import { MenuCatalogClient } from "@/components/customer/MenuCatalogClient";

export const dynamic = "force-dynamic";

export default async function RestaurantMenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getPublicMenuBySlug(slug);

  if (!data) {
    notFound();
  }

  return <MenuCatalogClient data={data} />;
}
