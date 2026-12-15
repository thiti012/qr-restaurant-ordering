"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  QrCode,
  Settings,
  UtensilsCrossed,
} from "lucide-react";
import type { UserRole } from "../../../db/schema";

const NAV_ITEMS: Array<{
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
}> = [
  { href: "/admin", label: "ภาพรวม", icon: LayoutDashboard },
  {
    href: "/admin/analytics",
    label: "แดชบอร์ดยอดขาย",
    icon: BarChart3,
    roles: ["owner", "manager"],
  },
  { href: "/admin/orders", label: "จัดการออเดอร์", icon: ClipboardList },
  {
    href: "/admin/menu",
    label: "จัดการเมนูอาหาร",
    icon: UtensilsCrossed,
    roles: ["owner", "manager"],
  },
  {
    href: "/admin/qr",
    label: "QR Code โต๊ะ",
    icon: QrCode,
    roles: ["owner", "manager"],
  },
  {
    href: "/admin/settings",
    label: "ตั้งค่าร้าน",
    icon: Settings,
    roles: ["owner", "manager"],
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "เจ้าของร้าน",
  manager: "ผู้จัดการ",
  staff: "พนักงาน",
};

export function AdminShell({
  user,
  restaurant,
  children,
}: {
  user: { id: string; name: string; email: string; role: UserRole };
  restaurant: { id: string; name: string; slug: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(user.role),
  );

  return (
    <div className="min-h-screen bg-[#faf7f2] text-[#1f1a17]">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-[#e8ded1] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#c84b31] text-white">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-[#1f1a17]">
                {restaurant.name}
              </p>
              <p className="text-[11px] text-[#685d54]">
                ระบบจัดการร้าน • {user.name} ({ROLE_LABELS[user.role]})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/r/${restaurant.slug}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs font-semibold text-[#1f1a17] transition hover:bg-[#f3ece1]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#c84b31]" />
              <span className="hidden sm:inline">ดูเมนูลูกค้า</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#e8ded1] bg-white px-3 text-xs font-semibold text-[#685d54] transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="เมนูผู้ดูแลระบบ"
          className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto border-t border-[#e8ded1]/60 px-4 py-2 sm:px-6"
        >
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-[#c84b31] text-white shadow-sm"
                    : "text-[#685d54] hover:bg-[#f3ece1] hover:text-[#1f1a17]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
