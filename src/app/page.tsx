import { redirect } from "next/navigation";
import { getCachedDefaultRestaurantSlug } from "@/lib/menu-queries";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string; lang?: string }>;
}) {
  const slug = await getCachedDefaultRestaurantSlug();
  const params = await searchParams;
  const queryParams = new URLSearchParams();
  if (params.table) {
    queryParams.set("table", params.table);
  }
  if (params.lang) {
    queryParams.set("lang", params.lang);
  }
  const qs = queryParams.toString();
  redirect(`/r/${slug}${qs ? `?${qs}` : ""}`);
}
