import { notFound } from "next/navigation";
import { getCachedPublicMenuBySlug } from "@/lib/menu-queries";
import { CategoryDetailClient } from "@/components/customer/CategoryDetailClient";

export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string; categoryId: string }>;
}) {
  const { slug, categoryId } = await params;
  const data = await getCachedPublicMenuBySlug(slug);
  if (!data) notFound();

  const category = data.categories.find((c) => c.id === categoryId);
  if (!category) notFound();

  return (
    <CategoryDetailClient
      slug={slug}
      categoryId={category.id}
      initialData={data}
    />
  );
}
