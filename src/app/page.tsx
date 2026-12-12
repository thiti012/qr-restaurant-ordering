import { redirect } from "next/navigation";
import { getCachedDefaultRestaurantSlug } from "@/lib/menu-queries";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string }>;
}) {
  const slug = await getCachedDefaultRestaurantSlug();
  const params = await searchParams;
  const query = params.table
    ? `?table=${encodeURIComponent(params.table)}`
    : "";
  redirect(`/r/${slug}${query}`);
}
