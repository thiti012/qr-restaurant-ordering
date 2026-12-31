import { notFound } from "next/navigation";
import { getCachedPublicMenuBySlug } from "@/lib/menu-queries";
import { CartProvider } from "@/store/cart-context";
import { LanguageProvider } from "@/store/language-context";
import { MenuCatalogProvider } from "@/store/menu-context";

export const revalidate = 300;

export default async function RestaurantCustomerLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const menu = await getCachedPublicMenuBySlug(slug);

  if (!menu) {
    notFound();
  }

  return (
    <LanguageProvider>
      <MenuCatalogProvider key={menu.restaurant.slug} initialMenu={menu}>
        <CartProvider slug={slug}>
          <div className="min-h-screen bg-[#faf7f2] text-[#1f1a17]">
            {children}
          </div>
        </CartProvider>
      </MenuCatalogProvider>
    </LanguageProvider>
  );
}
