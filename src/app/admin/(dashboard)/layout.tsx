import { redirect } from "next/navigation";
import { getCurrentServerAdmin } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getCurrentServerAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  return (
    <AdminShell user={admin.user} restaurant={admin.restaurant}>
      {children}
    </AdminShell>
  );
}
