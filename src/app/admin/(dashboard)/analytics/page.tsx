import { redirect } from "next/navigation";
import { AnalyticsDashboardClient } from "@/components/admin/AnalyticsDashboardClient";
import { getCurrentServerAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage() {
  const admin = await getCurrentServerAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  if (admin.user.role === "staff") {
    redirect("/admin");
  }

  return <AnalyticsDashboardClient />;
}
