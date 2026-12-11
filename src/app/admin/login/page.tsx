"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, LogIn, UtensilsCrossed } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ไม่สามารถเข้าสู่ระบบได้");
        setLoading(false);
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const nextPath = params.get("next");
      const safeNext =
        nextPath && nextPath.startsWith("/admin") && nextPath !== "/admin/login"
          ? nextPath
          : "/admin";

      router.push(safeNext);
      router.refresh();
    } catch {
      setError("การเชื่อมต่อขัดข้อง กรุณาลองใหม่อีกครั้ง");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf7f2] px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#e8ded1] bg-white p-8 shadow-lg">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#c84b31] text-white shadow-sm">
            <UtensilsCrossed className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-[#1f1a17]">
            ระบบจัดการร้านอาหาร
          </h1>
          <p className="mt-1 text-xs text-[#685d54]">
            เข้าสู่ระบบหลังบ้าน (Admin Dashboard) เพื่อจัดการเมนูและออเดอร์
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="admin-email"
              className="block text-xs font-bold text-[#1f1a17]"
            >
              อีเมลผู้ดูแล / พนักงาน
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@restaurant.th"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 text-sm text-[#1f1a17] focus:border-[#c84b31] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-xs font-bold text-[#1f1a17]"
            >
              รหัสผ่าน
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 text-sm text-[#1f1a17] focus:border-[#c84b31] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            id="admin-login-submit"
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#c84b31] text-sm font-bold text-white shadow-sm transition hover:bg-[#ad3c24] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-[#e8ded1] pt-4 text-xs text-[#685d54]">
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3.5 w-3.5" />
            ป้องกันด้วย JWT HTTP-only Cookie
          </span>
          <Link href="/" className="font-semibold text-[#c84b31] hover:underline">
            กลับหน้าเมนูลูกค้า
          </Link>
        </div>
      </div>
    </div>
  );
}
