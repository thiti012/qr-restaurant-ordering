import { notFound } from "next/navigation";
import { getPublicRestaurantBySlug } from "@/lib/menu-queries";
import { CartProvider } from "@/store/cart-context";

export const dynamic = "force-dynamic";

export default async function RestaurantCustomerLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const restaurant = await getPublicRestaurantBySlug(slug);

  if (!restaurant) {
    notFound();
  }

  return (
    <CartProvider slug={slug}>
      <div className="min-h-screen bg-[#faf7f2] text-[#1f1a17]">
        {children}
      </div>
    </CartProvider>
  );
}
