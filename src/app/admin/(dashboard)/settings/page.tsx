"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCircle2, Save, Send, Sparkles, Upload } from "lucide-react";

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [testingLine, setTestingLine] = useState(false);
  const [translatingProfile, setTranslatingProfile] = useState(false);

  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [addressEn, setAddressEn] = useState("");

  const [lineEnabled, setLineEnabled] = useState(false);
  const [lineTargetId, setLineTargetId] = useState("");
  const [newLineToken, setNewLineToken] = useState("");
  const [hasSavedDbLineToken, setHasSavedDbLineToken] = useState(false);
  const [clearLineToken, setClearLineToken] = useState(false);

  const [ttsEnabledDefault, setTtsEnabledDefault] = useState(true);
  const [currencySymbol, setCurrencySymbol] = useState("฿");
  const [qrBaseUrl, setQrBaseUrl] = useState("http://localhost:3000");
  const [defaultTablesCount, setDefaultTablesCount] = useState(10);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setName(data.restaurant.name ?? "");
      setNameEn(data.restaurant.nameEn ?? "");
      setDescription(data.restaurant.description ?? "");
      setDescriptionEn(data.restaurant.descriptionEn ?? "");
      setLogoUrl(data.restaurant.logoUrl ?? "");
      setPhone(data.restaurant.phone ?? "");
      setAddress(data.restaurant.address ?? "");
      setAddressEn(data.restaurant.addressEn ?? "");

      setLineEnabled(Boolean(data.settings.lineEnabled));
      setLineTargetId(data.settings.lineTargetId ?? "");
      setHasSavedDbLineToken(Boolean(data.settings.hasSavedDbLineToken));
      setTtsEnabledDefault(Boolean(data.settings.ttsEnabledDefault));
      setCurrencySymbol(data.settings.currencySymbol ?? "฿");
      setQrBaseUrl(data.settings.qrBaseUrl ?? "http://localhost:3000");
      setDefaultTablesCount(data.settings.defaultTablesCount ?? 10);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "logo");
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "อัปโหลดโลโก้ไม่สำเร็จ",
        });
      } else {
        setLogoUrl(data.url);
      }
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          nameEn: nameEn.trim() || null,
          description: description.trim() || null,
          descriptionEn: descriptionEn.trim() || null,
          logoUrl: logoUrl.trim() || null,
          phone: phone.trim() || null,
          address: address.trim() || null,
          addressEn: addressEn.trim() || null,
          lineEnabled,
          lineTargetId: lineTargetId.trim() || null,
          lineChannelAccessToken: newLineToken.trim() || null,
          clearLineToken,
          ttsEnabledDefault,
          currencySymbol: currencySymbol.trim() || "฿",
          qrBaseUrl: qrBaseUrl.trim() || null,
          defaultTablesCount: Number(defaultTablesCount) || 10,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "บันทึกการตั้งค่าไม่สำเร็จ",
        });
      } else {
        setNewLineToken("");
        setClearLineToken(false);
        setHasSavedDbLineToken(Boolean(data.settings.hasSavedDbLineToken));
        setFeedback({
          type: "success",
          text: "บันทึกการตั้งค่าร้านเรียบร้อยแล้ว",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestLine = async () => {
    setTestingLine(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/settings/test-line", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "ส่งข้อความทดสอบ LINE ไม่สำเร็จ",
        });
      } else {
        setFeedback({
          type: "success",
          text: data.message || "ส่งข้อความทดสอบ LINE สำเร็จ",
        });
      }
    } finally {
      setTestingLine(false);
    }
  };

  const handleTranslateProfile = async () => {
    if (translatingProfile || saving) return;

    const hasName = name.trim().length > 0;
    const hasDesc = description.trim().length > 0;
    const hasAddr = address.trim().length > 0;

    if (!hasName && !hasDesc && !hasAddr) {
      setFeedback({
        type: "error",
        text: "กรุณากรอกข้อมูลร้านภาษาไทยก่อนกดแปลภาษา",
      });
      return;
    }

    const hasEmptyEn =
      (hasName && !nameEn.trim()) ||
      (hasDesc && !descriptionEn.trim()) ||
      (hasAddr && !addressEn.trim());

    const texts: string[] = [];
    let nameSlot = -1;
    let descSlot = -1;
    let addrSlot = -1;

    if (hasName && (!hasEmptyEn || !nameEn.trim())) {
      nameSlot = texts.length;
      texts.push(name.trim());
    }
    if (hasDesc && (!hasEmptyEn || !descriptionEn.trim())) {
      descSlot = texts.length;
      texts.push(description.trim());
    }
    if (hasAddr && (!hasEmptyEn || !addressEn.trim())) {
      addrSlot = texts.length;
      texts.push(address.trim());
    }
    if (texts.length === 0) return;

    setTranslatingProfile(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "แปลข้อมูลร้านไม่สำเร็จ",
        });
        return;
      }

      if (nameSlot >= 0 && data.translations?.[nameSlot]) {
        setNameEn(data.translations[nameSlot]);
      }
      if (descSlot >= 0 && data.translations?.[descSlot]) {
        setDescriptionEn(data.translations[descSlot]);
      }
      if (addrSlot >= 0 && data.translations?.[addrSlot]) {
        setAddressEn(data.translations[addrSlot]);
      }

      setFeedback({
        type: "success",
        text: "แปลข้อมูลร้านเป็นภาษาอังกฤษแล้ว กดบันทึกการตั้งค่าเพื่อใช้งาน",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "ไม่สามารถเชื่อมต่อระบบแปลภาษาได้",
      });
    } finally {
      setTranslatingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
        กำลังโหลดการตั้งค่าร้าน...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1f1a17]">ตั้งค่าร้านอาหาร</h1>
        <p className="text-xs text-[#685d54]">
          กำหนดข้อมูลร้าน โลโก้ การแจ้งเตือน LINE Messaging API และค่าเริ่มต้น QR Code
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* Restaurant Profile */}
        <section className="rounded-2xl border border-[#e8ded1] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#1f1a17]">ข้อมูลร้านและโลโก้</h2>
              <p className="text-[11px] text-[#685d54]">
                ช่องภาษาอังกฤษที่เว้นว่างไว้จะถูกแปลอัตโนมัติทันทีตอนกดบันทึก
              </p>
            </div>
            <button
              type="button"
              onClick={handleTranslateProfile}
              disabled={translatingProfile || saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2e6f40]/30 bg-[#faf7f2] px-3 py-1.5 text-xs font-bold text-[#2e6f40] transition hover:bg-[#eef7f0] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {translatingProfile ? "กำลังแปล..." : "แปลข้อมูลร้านเป็นอังกฤษอัตโนมัติ"}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Restaurant Logo"
                className="h-20 w-20 rounded-2xl border border-[#e8ded1] bg-[#faf7f2] object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-dashed border-[#e8ded1] bg-[#faf7f2] text-xs text-[#685d54]">
                ไม่มีโลโก้
              </div>
            )}

            <div className="flex-1 space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 py-2 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]">
                <Upload className="h-3.5 w-3.5 text-[#c84b31]" />
                {uploadingLogo ? "กำลังอัปโหลด..." : "อัปโหลดโลโก้ร้าน"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleLogoUpload}
                  disabled={uploadingLogo}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="หรือวาง URL โลโก้ร้าน"
                className="h-9 w-full rounded-xl border border-[#e8ded1] bg-white px-3 text-xs"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                ชื่อร้านอาหาร (ไทย) *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                ชื่อร้านอาหาร (English - ไม่บังคับ)
              </label>
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Baan Rao Kanom Jeen"
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                คำแนะนำร้าน (ไทย)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                คำแนะนำร้าน (English - ไม่บังคับ)
              </label>
              <textarea
                rows={2}
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                placeholder="English restaurant description"
                className="mt-1 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                เบอร์โทรติดต่อ
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                ที่อยู่ร้าน (ไทย)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                ที่อยู่ร้าน (English)
              </label>
              <input
                type="text"
                value={addressEn}
                onChange={(e) => setAddressEn(e.target.value)}
                placeholder="English address"
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>
          </div>
        </section>

        {/* LINE Messaging API */}
        <section className="rounded-2xl border border-[#e8ded1] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#2e6f40]" />
              <h2 className="text-base font-bold text-[#1f1a17]">
                การแจ้งเตือน LINE Messaging API
              </h2>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1f1a17]">
              <input
                type="checkbox"
                checked={lineEnabled}
                onChange={(e) => setLineEnabled(e.target.checked)}
              />
              เปิดแจ้งเตือนเมื่อมีออเดอร์ใหม่
            </label>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                LINE Target ID (User ID หรือ Group ID)
              </label>
              <input
                type="text"
                value={lineTargetId}
                onChange={(e) => setLineTargetId(e.target.value)}
                placeholder="เช่น Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx หรือ Cxxxxxxxxxxxxxxxx"
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[#1f1a17]">
                  Channel Access Token (เข้ารหัสก่อนจัดเก็บ)
                </label>
                {hasSavedDbLineToken && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2e6f40]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    บันทึก Token ไว้แล้ว
                  </span>
                )}
              </div>
              <input
                type="password"
                value={newLineToken}
                onChange={(e) => {
                  setNewLineToken(e.target.value);
                  setClearLineToken(false);
                }}
                placeholder={
                  hasSavedDbLineToken
                    ? "เว้นว่างหากต้องการใช้ Token เดิม หรือวาง Token ใหม่เพื่อเปลี่ยน"
                    : "วาง LINE Channel Access Token ที่นี่"
                }
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
              {hasSavedDbLineToken && (
                <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#685d54]">
                  <input
                    type="checkbox"
                    checked={clearLineToken}
                    onChange={(e) => setClearLineToken(e.target.checked)}
                  />
                  ล้าง Token ที่บันทึกไว้ในระบบ
                </label>
              )}
            </div>

            <div className="pt-1">
              <button
                type="button"
                disabled={testingLine}
                onClick={handleTestLine}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2e6f40] bg-[#2e6f40]/5 px-4 py-2 text-xs font-bold text-[#2e6f40] hover:bg-[#2e6f40]/10 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {testingLine
                  ? "กำลังส่งข้อความทดสอบ..."
                  : "ทดสอบส่งแจ้งเตือน LINE"}
              </button>
            </div>
          </div>
        </section>

        {/* QR & TTS Defaults */}
        <section className="rounded-2xl border border-[#e8ded1] bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#1f1a17]">
            เสียงแจ้งเตือน (TTS) และ QR Code
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#1f1a17]">
                Base URL สำหรับสร้าง QR Code
              </label>
              <input
                type="url"
                value={qrBaseUrl}
                onChange={(e) => setQrBaseUrl(e.target.value)}
                placeholder="https://your-restaurant.netlify.app"
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                จำนวนโต๊ะเริ่มต้น
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={defaultTablesCount}
                onChange={(e) =>
                  setDefaultTablesCount(Number(e.target.value) || 10)
                }
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-6">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1f1a17]">
              <input
                type="checkbox"
                checked={ttsEnabledDefault}
                onChange={(e) => setTtsEnabledDefault(e.target.checked)}
              />
              เปิดเสียงอ่านภาษาไทยอัตโนมัติเป็นค่าเริ่มต้น
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1f1a17]">
              สัญลักษณ์สกุลเงิน
              <input
                type="text"
                maxLength={5}
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="h-8 w-14 rounded-lg border border-[#e8ded1] bg-[#faf7f2] px-2 text-center text-xs"
              />
            </label>
          </div>
        </section>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#c84b31] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#ad3c24] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่าทั้งหมด"}
          </button>
        </div>
      </form>
    </div>
  );
}
