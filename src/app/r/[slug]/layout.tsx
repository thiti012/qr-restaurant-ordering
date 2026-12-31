import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCachedPublicMenuBySlug } from "@/lib/menu-queries";
import { CartProvider } from "@/store/cart-context";
import { LanguageProvider } from "@/store/language-context";
import { MenuCatalogProvider } from "@/store/menu-context";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const menu = await getCachedPublicMenuBySlug(slug);
  if (!menu) {
    return { title: "ไม่พบร้านอาหาร" };
  }
  return {
    title: `${menu.restaurant.name} | เมนูสั่งอาหาร`,
    description:
      menu.restaurant.description ??
      `ดูเมนูและสั่งอาหารจาก ${menu.restaurant.name}`,
  };
}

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
          <div className="min-h-screen bg-[#faf7f2] text-[#1e1a17]">
            {children}
          </div>
        </CartProvider>
      </MenuCatalogProvider>
    </LanguageProvider>
  );
}
