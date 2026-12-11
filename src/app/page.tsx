import { redirect } from "next/navigation";
import { getDefaultRestaurantSlug } from "@/lib/menu-queries";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string }>;
}) {
  const slug = await getDefaultRestaurantSlug();
  const params = await searchParams;
  const query = params.table
    ? `?table=${encodeURIComponent(params.table)}`
    : "";
  redirect(`/r/${slug}${query}`);
}
