"use client";

import { useState } from "react";
import { Sparkles, Upload, X } from "lucide-react";
import {
  OptionGroupEditor,
  type EditableOptionGroup,
} from "./OptionGroupEditor";

export interface AdminCategoryItem {
  id: string;
  name: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  sortOrder: number;
  isActive: boolean;
  itemCount?: number;
}

export interface AdminMenuItem {
  id: string;
  categoryId: string;
  categoryName: string | null;
  name: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  basePrice: number;
  isAvailable: boolean;
  sortOrder: number;
  options: EditableOptionGroup[];
}

export function MenuFormModal({
  categories,
  initialItem,
  onClose,
  onSaved,
}: {
  categories: AdminCategoryItem[];
  initialItem: AdminMenuItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initialItem?.name ?? "");
  const [nameEn, setNameEn] = useState(initialItem?.nameEn ?? "");
  const [categoryId, setCategoryId] = useState(
    initialItem?.categoryId ?? categories[0]?.id ?? "",
  );
  const [description, setDescription] = useState(
    initialItem?.description ?? "",
  );
  const [descriptionEn, setDescriptionEn] = useState(
    initialItem?.descriptionEn ?? "",
  );
  const [imageUrl, setImageUrl] = useState(initialItem?.imageUrl ?? "");
  const [basePrice, setBasePrice] = useState(
    initialItem ? String(initialItem.basePrice) : "60",
  );
  const [sortOrder, setSortOrder] = useState(
    initialItem ? String(initialItem.sortOrder) : "0",
  );
  const [isAvailable, setIsAvailable] = useState(
    initialItem?.isAvailable ?? true,
  );
  const [options, setOptions] = useState<EditableOptionGroup[]>(
    initialItem?.options ?? [],
  );

  const [uploading, setUploading] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [translateNotice, setTranslateNotice] = useState<string | null>(null);

  const handleAutoTranslate = async () => {
    if (translating || saving) return;

    const hasNameTh = name.trim().length > 0;
    const hasDescTh = description.trim().length > 0;
    const hasAnyOptionTh = options.some(
      (g) => g.name.trim().length > 0 || g.values.some((v) => v.name.trim().length > 0),
    );

    if (!hasNameTh && !hasDescTh && !hasAnyOptionTh) {
      setTranslateNotice("กรุณากรอกชื่ออาหารหรือข้อความภาษาไทยก่อนกดแปล");
      return;
    }

    const hasEmptyEn =
      (hasNameTh && !nameEn.trim()) ||
      (hasDescTh && !descriptionEn.trim()) ||
      options.some(
        (g) =>
          (g.name.trim().length > 0 && !(g.nameEn ?? "").trim()) ||
          g.values.some((v) => v.name.trim().length > 0 && !(v.nameEn ?? "").trim()),
      );

    const texts: string[] = [];
    let nameSlot = -1;
    let descSlot = -1;
    const groupSlots = new Map<number, number>();
    const valueSlots = new Map<string, number>();

    if (hasNameTh && (!hasEmptyEn || !nameEn.trim())) {
      nameSlot = texts.length;
      texts.push(name.trim());
    }
    if (hasDescTh && (!hasEmptyEn || !descriptionEn.trim())) {
      descSlot = texts.length;
      texts.push(description.trim());
    }
    options.forEach((group, groupIdx) => {
      if (group.name.trim() && (!hasEmptyEn || !(group.nameEn ?? "").trim())) {
        groupSlots.set(groupIdx, texts.length);
        texts.push(group.name.trim());
      }
      group.values.forEach((val, valIdx) => {
        if (val.name.trim() && (!hasEmptyEn || !(val.nameEn ?? "").trim())) {
          valueSlots.set(`${groupIdx}:${valIdx}`, texts.length);
          texts.push(val.name.trim());
        }
      });
    });

    if (texts.length === 0) return;

    setTranslating(true);
    setError(null);
    setTranslateNotice(null);

    try {
      const res = await fetch("/api/admin/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ไม่สามารถแปลภาษาได้ในขณะนี้");
        return;
      }

      const translations: Array<string | null> = Array.isArray(data.translations)
        ? data.translations
        : [];

      const translatedName = nameSlot >= 0 ? translations[nameSlot] : null;
      if (translatedName) {
        setNameEn(translatedName);
      }

      const translatedDesc = descSlot >= 0 ? translations[descSlot] : null;
      if (translatedDesc) {
        setDescriptionEn(translatedDesc);
      }

      if (groupSlots.size > 0 || valueSlots.size > 0) {
        setOptions((prev) =>
          prev.map((group, gIdx) => {
            const gSlot = groupSlots.get(gIdx);
            const gTranslated =
              gSlot !== undefined ? translations[gSlot] : null;
            const nextGroupEn = gTranslated || group.nameEn;

            return {
              ...group,
              nameEn: nextGroupEn,
              values: group.values.map((val, vIdx) => {
                const vSlot = valueSlots.get(`${gIdx}:${vIdx}`);
                const vTranslated =
                  vSlot !== undefined ? translations[vSlot] : null;
                return {
                  ...val,
                  nameEn: vTranslated || val.nameEn,
                };
              }),
            };
          }),
        );
      }

      setTranslateNotice(
        "เติมคำแปลภาษาอังกฤษแล้ว สามารถปรับแก้ข้อความได้ตามต้องการก่อนบันทึก",
      );
    } catch {
      setError("ไม่สามารถเชื่อมต่อระบบแปลภาษาได้");
    } finally {
      setTranslating(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "menu");

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "อัปโหลดรูปไม่สำเร็จ");
      } else {
        setImageUrl(data.url);
      }
    } catch {
      setError("เกิดข้อผิดพลาดระหว่างอัปโหลดรูปภาพ");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const payload = {
        categoryId,
        name: name.trim(),
        nameEn: nameEn.trim() || null,
        description: description.trim() || null,
        descriptionEn: descriptionEn.trim() || null,
        imageUrl: imageUrl.trim() || null,
        basePrice: Number(basePrice) || 0,
        sortOrder: Number.parseInt(sortOrder, 10) || 0,
        isAvailable,
        options: options.map((opt, idx) => ({
          ...opt,
          nameEn: opt.nameEn?.trim() || null,
          sortOrder: idx + 1,
          values: opt.values.map((val, vIdx) => ({
            ...val,
            nameEn: val.nameEn?.trim() || null,
            sortOrder: vIdx + 1,
          })),
        })),
      };

      const url = initialItem
        ? `/api/admin/menu-items/${initialItem.id}`
        : "/api/admin/menu-items";
      const method = initialItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "บันทึกข้อมูลเมนูไม่สำเร็จ");
        setSaving(false);
        return;
      }

      onSaved();
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#e8ded1] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#e8ded1] pb-3">
          <h2 className="text-lg font-bold text-[#1f1a17]">
            {initialItem ? `แก้ไขเมนู: ${initialItem.name}` : "เพิ่มเมนูอาหารใหม่"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#685d54] hover:bg-[#f3ece1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e8ded1] bg-[#faf7f2] px-3.5 py-2.5">
            <p className="text-[11px] leading-relaxed text-[#685d54]">
              สามารถเว้นว่างช่องภาษาอังกฤษไว้ได้ ระบบจะแปลให้อัตโนมัติทันทีตอนกดบันทึก
            </p>
            <button
              type="button"
              id="auto-translate-menu-btn"
              onClick={handleAutoTranslate}
              disabled={translating || saving}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#2e6f40]/30 bg-white px-3 py-1.5 text-xs font-bold text-[#2e6f40] shadow-xs transition hover:bg-[#eef7f0] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {translating ? "กำลังแปล..." : "แปลภาษาอังกฤษอัตโนมัติ (TH → EN)"}
            </button>
          </div>

          {translateNotice && (
            <p className="rounded-xl bg-[#eef7f0] px-3 py-2 text-xs font-medium text-[#2e6f40]">
              {translateNotice}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                ชื่ออาหาร (ภาษาไทย) *
              </label>
              <input
                id="menu-name-th-input"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="เช่น ขนมจีนน้ำเงี้ยว"
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                ชื่ออาหาร (English - ไม่บังคับ)
              </label>
              <input
                id="menu-name-en-input"
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Kanom Jeen Nam Ngiao"
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                หมวดหมู่ *
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#1f1a17]">
                  ราคาเริ่มต้น (บาท) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  step="1"
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1f1a17]">
                  ลำดับการแสดง
                </label>
                <input
                  type="number"
                  min={0}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                รายละเอียดอาหาร (ภาษาไทย)
              </label>
              <textarea
                id="menu-desc-th-input"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="คำอธิบายส่วนประกอบหรือจุดเด่นของเมนู"
                className="mt-1 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1f1a17]">
                รายละเอียดอาหาร (English - ไม่บังคับ)
              </label>
              <textarea
                id="menu-desc-en-input"
                rows={2}
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                placeholder="English dish description for foreign customers"
                className="mt-1 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1f1a17]">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
              />
              พร้อมขาย (Available)
            </label>
          </div>

          {/* Image Upload & Preview */}
          <div className="rounded-xl border border-[#e8ded1] bg-[#faf7f2]/70 p-3.5">
            <label className="block text-xs font-bold text-[#1f1a17]">
              รูปภาพอาหาร
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt="Preview"
                  className="h-20 w-24 rounded-xl border border-[#e8ded1] bg-white object-cover"
                />
              ) : (
                <div className="flex h-20 w-24 items-center justify-center rounded-xl border border-dashed border-[#e8ded1] bg-white text-[11px] text-[#685d54]">
                  ไม่มีรูป
                </div>
              )}

              <div className="flex-1 space-y-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e8ded1] bg-white px-3.5 py-2 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]">
                  <Upload className="h-3.5 w-3.5 text-[#c84b31]" />
                  {uploading ? "กำลังอัปโหลด..." : "อัปโหลดรูปภาพ (JPG/PNG/WebP)"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileUpload}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="หรือวาง URL รูปภาพ เช่น /images/menu/nam-ngiao.jpg"
                  className="h-9 w-full rounded-lg border border-[#e8ded1] bg-white px-3 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Option Groups */}
          <OptionGroupEditor options={options} onChange={setOptions} />

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#e8ded1] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#e8ded1] bg-white px-4 py-2.5 text-xs font-bold text-[#685d54] hover:bg-[#f3ece1]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="rounded-xl bg-[#c84b31] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#ad3c24] disabled:opacity-60"
            >
              {saving ? "กำลังบันทึก..." : "บันทึกเมนูอาหาร"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
