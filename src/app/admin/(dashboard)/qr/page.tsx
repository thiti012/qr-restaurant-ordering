"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, Printer, QrCode } from "lucide-react";

interface SettingsSummary {
  restaurant: {
    name: string;
    slug: string;
    logoUrl: string | null;
  };
  settings: {
    qrBaseUrl: string;
    defaultTablesCount: number;
  };
}

export default function AdminQrGeneratorPage() {
  const [info, setInfo] = useState<SettingsSummary | null>(null);
  const [tableInput, setTableInput] = useState("1");
  const [mode, setMode] = useState<"main" | "table">("table");
  const [svgMarkup, setSvgMarkup] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/settings", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setInfo(data);
        }
      } catch {
        // Ignore transient errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeTable = mode === "table" ? tableInput.trim() : "";

  useEffect(() => {
    let cancelled = false;
    const query = activeTable
      ? `?table=${encodeURIComponent(activeTable)}&format=svg`
      : "?format=svg";
    (async () => {
      try {
        const res = await fetch(`/api/admin/qr${query}`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const text = await res.text();
        if (!cancelled) {
          setSvgMarkup(text);
          setTargetUrl(res.headers.get("X-QR-Target-URL") ?? "");
        }
      } catch {
        // Ignore transient errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTable]);

  const handleCopy = async () => {
    if (!targetUrl) return;
    await navigator.clipboard.writeText(targetUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const tablesCount = info?.settings.defaultTablesCount ?? 10;
  const quickTables = Array.from({ length: Math.min(tablesCount, 24) }, (_, i) =>
    String(i + 1),
  );

  const downloadUrl = (format: "svg" | "png") => {
    const params = new URLSearchParams({ format, download: "1" });
    if (activeTable) params.set("table", activeTable);
    return `/api/admin/qr?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1f1a17]">
            สร้าง QR Code สำหรับโต๊ะอาหาร
          </h1>
          <p className="text-xs text-[#685d54]">
            ดาวน์โหลดไฟล์ SVG/PNG หรือพิมพ์ป้ายตั้งโต๊ะให้ลูกค้าสแกนสั่งอาหารได้ทันที
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f1a17] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#332c28]"
        >
          <Printer className="h-4 w-4" />
          พิมพ์ป้าย QR นี้
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls */}
        <section className="no-print rounded-2xl border border-[#e8ded1] bg-white p-5 shadow-sm lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#1f1a17]">
            <QrCode className="h-4 w-4 text-[#c84b31]" />
            เลือกประเภท QR Code
          </h2>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("main")}
              className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                mode === "main"
                  ? "border-[#c84b31] bg-[#c84b31] text-white"
                  : "border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17]"
              }`}
            >
              QR เมนูหลักร้าน
            </button>
            <button
              type="button"
              onClick={() => setMode("table")}
              className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                mode === "table"
                  ? "border-[#c84b31] bg-[#c84b31] text-white"
                  : "border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17]"
              }`}
            >
              QR แยกตามโต๊ะ
            </button>
          </div>

          {mode === "table" && (
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#1f1a17]">
                  หมายเลข / ชื่อโต๊ะ
                </label>
                <input
                  type="text"
                  value={tableInput}
                  onChange={(e) => setTableInput(e.target.value)}
                  placeholder="เช่น 1, 5, VIP1"
                  className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
                />
              </div>

              <div>
                <p className="text-[11px] font-semibold text-[#685d54]">
                  เลือกโต๊ะด่วน:
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {quickTables.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTableInput(t)}
                      className={`h-8 min-w-8 rounded-lg border px-2 text-xs font-bold tabular-nums ${
                        tableInput === t
                          ? "border-[#c84b31] bg-[#c84b31] text-white"
                          : "border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17] hover:bg-[#f3ece1]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {targetUrl && (
            <div className="mt-5 rounded-xl border border-[#e8ded1] bg-[#faf7f2] p-3">
              <p className="text-[11px] font-semibold text-[#685d54]">
                ลิงก์ปลายทางใน QR Code:
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="truncate text-xs text-[#1f1a17]">
                  {targetUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#1f1a17] shadow-sm"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#2e6f40]" />
                      คัดลอกแล้ว
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      คัดลอก
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <a
              href={downloadUrl("png")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#c84b31] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#ad3c24]"
            >
              <Download className="h-4 w-4" />
              ดาวน์โหลด PNG
            </a>
            <a
              href={downloadUrl("svg")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e8ded1] bg-white px-4 py-2.5 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
            >
              <Download className="h-4 w-4" />
              ดาวน์โหลด SVG
            </a>
          </div>
        </section>

        {/* Printable Table Tent Preview */}
        <section className="flex items-center justify-center lg:col-span-7">
          <div className="w-full max-w-sm rounded-3xl border-2 border-[#e8ded1] bg-white p-7 text-center shadow-md">
            <p className="text-xs font-bold uppercase tracking-wider text-[#c84b31]">
              สแกนเพื่อสั่งอาหาร
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#1f1a17]">
              {info?.restaurant.name ?? "ร้านอาหาร"}
            </h2>

            {activeTable && (
              <div className="mt-2 inline-block rounded-full bg-[#2e6f40] px-4 py-1 text-sm font-bold text-white">
                โต๊ะ {activeTable}
              </div>
            )}

            <div className="mx-auto mt-5 flex aspect-square max-w-[260px] items-center justify-center rounded-2xl border border-[#e8ded1] bg-white p-3">
              {svgMarkup ? (
                <div
                  className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: svgMarkup }}
                />
              ) : (
                <span className="text-xs text-[#685d54]">
                  กำลังสร้าง QR Code...
                </span>
              )}
            </div>

            <p className="mt-4 text-sm font-bold text-[#1f1a17]">
              เปิดกล้องมือถือสแกน QR Code
            </p>
            <p className="mt-1 text-xs text-[#685d54]">
              เลือกเมนู ปรับระดับความเผ็ด และส่งออเดอร์ได้ทันที
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#685d54]">
              Scan to Order • Menu available in TH / EN
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
