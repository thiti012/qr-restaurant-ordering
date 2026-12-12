"use client";

import { useCallback, useEffect, useState } from "react";
import { Edit3, FolderPlus, Plus, Power, Sparkles, Trash2, X } from "lucide-react";
import {
  MenuFormModal,
  type AdminCategoryItem,
  type AdminMenuItem,
} from "@/components/admin/MenuFormModal";
import { formatBaht } from "@/lib/pricing";

export default function AdminMenuPage() {
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [items, setItems] = useState<AdminMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");

  // Menu item modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminMenuItem | null>(null);

  // Category creation state
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryNameEn, setNewCategoryNameEn] = useState("");
  const [newCategoryDesc, setNewCategoryDesc] = useState("");
  const [catError, setCatError] = useState<string | null>(null);

  // Category edit modal state
  const [editingCategory, setEditingCategory] =
    useState<AdminCategoryItem | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatNameEn, setEditCatNameEn] = useState("");
  const [editCatDesc, setEditCatDesc] = useState("");
  const [editCatDescEn, setEditCatDescEn] = useState("");
  const [savingCat, setSavingCat] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [translatingCat, setTranslatingCat] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [catRes, itemRes] = await Promise.all([
        fetch("/api/admin/categories", { cache: "no-store" }),
        fetch("/api/admin/menu-items", { cache: "no-store" }),
      ]);
      const [catData, itemData] = await Promise.all([
        catRes.json().catch(() => ({})),
        itemRes.json().catch(() => ({})),
      ]);
      if (catRes.ok) {
        setCategories(catData.categories ?? []);
      }
      if (itemRes.ok) {
        setItems(itemData.items ?? []);
      }
      if (!catRes.ok || !itemRes.ok) {
        setCatError(
          catData.error ||
            itemData.error ||
            "โหลดข้อมูลเมนูไม่สำเร็จ กรุณารีเฟรชหน้าใหม่อีกครั้ง",
        );
      }
    } catch {
      setCatError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อโหลดข้อมูลเมนูได้");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadAll();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim() || addingCat) return;
    setAddingCat(true);
    setCatError(null);

    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCategoryName.trim(),
          nameEn: newCategoryNameEn.trim() || null,
          description: newCategoryDesc.trim() || null,
          sortOrder: categories.length + 1,
          isActive: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCatError(data.error || "เพิ่มหมวดหมู่ไม่สำเร็จ");
        return;
      }
      setNewCategoryName("");
      setNewCategoryNameEn("");
      setNewCategoryDesc("");
      loadAll();
    } catch {
      setCatError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อเพิ่มหมวดหมู่ได้");
    } finally {
      setAddingCat(false);
    }
  };

  const openEditCategory = (cat: AdminCategoryItem) => {
    setCatError(null);
    setEditingCategory(cat);
    setEditCatName(cat.name);
    setEditCatNameEn(cat.nameEn ?? "");
    setEditCatDesc(cat.description ?? "");
    setEditCatDescEn(cat.descriptionEn ?? "");
  };

  const handleSaveCategoryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory || savingCat) return;
    setSavingCat(true);
    setCatError(null);

    try {
      const res = await fetch(`/api/admin/categories/${editingCategory.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editCatName.trim(),
          nameEn: editCatNameEn.trim() || null,
          description: editCatDesc.trim() || null,
          descriptionEn: editCatDescEn.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCatError(data.error || "บันทึกหมวดหมู่ไม่สำเร็จ");
        return;
      }
      setEditingCategory(null);
      loadAll();
    } catch {
      setCatError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อบันทึกหมวดหมู่ได้");
    } finally {
      setSavingCat(false);
    }
  };

  const handleTranslateNewCategory = async () => {
    if (translatingCat) return;
    if (!newCategoryName.trim()) {
      setCatError("กรุณากรอกชื่อหมวดหมู่ภาษาไทยก่อนกดแปล");
      return;
    }
    setTranslatingCat(true);
    setCatError(null);
    try {
      const res = await fetch("/api/admin/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts: [newCategoryName.trim()] }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCatError(data.error || "แปลชื่อหมวดหมู่ไม่สำเร็จ");
        return;
      }
      if (data.translations?.[0]) {
        setNewCategoryNameEn(data.translations[0]);
      }
    } catch {
      setCatError("ไม่สามารถเชื่อมต่อระบบแปลภาษาได้");
    } finally {
      setTranslatingCat(false);
    }
  };

  const handleTranslateEditCategory = async () => {
    if (translatingCat) return;
    const hasName = editCatName.trim().length > 0;
    const hasDesc = editCatDesc.trim().length > 0;
    if (!hasName && !hasDesc) return;

    const hasEmptyEn =
      (hasName && !editCatNameEn.trim()) || (hasDesc && !editCatDescEn.trim());

    const texts: string[] = [];
    let nameSlot = -1;
    let descSlot = -1;

    if (hasName && (!hasEmptyEn || !editCatNameEn.trim())) {
      nameSlot = texts.length;
      texts.push(editCatName.trim());
    }
    if (hasDesc && (!hasEmptyEn || !editCatDescEn.trim())) {
      descSlot = texts.length;
      texts.push(editCatDesc.trim());
    }
    if (texts.length === 0) return;

    setTranslatingCat(true);
    setCatError(null);
    try {
      const res = await fetch("/api/admin/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCatError(data.error || "แปลหมวดหมู่ไม่สำเร็จ");
        return;
      }
      if (nameSlot >= 0 && data.translations?.[nameSlot]) {
        setEditCatNameEn(data.translations[nameSlot]);
      }
      if (descSlot >= 0 && data.translations?.[descSlot]) {
        setEditCatDescEn(data.translations[descSlot]);
      }
    } catch {
      setCatError("ไม่สามารถเชื่อมต่อระบบแปลภาษาได้");
    } finally {
      setTranslatingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: AdminCategoryItem) => {
    setCatError(null);
    try {
      const res = await fetch(`/api/admin/categories/${cat.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCatError(data.error || "ลบหมวดหมู่ไม่สำเร็จ");
        return;
      }
      loadAll();
    } catch {
      setCatError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อลบหมวดหมู่ได้");
    }
  };

  const handleToggleAvailability = async (item: AdminMenuItem) => {
    const res = await fetch(`/api/admin/menu-items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    if (res.ok) {
      loadAll();
    }
  };

  const handleDeleteItem = async (item: AdminMenuItem) => {
    if (!window.confirm(`ยืนยันลบเมนู "${item.name}" หรือไม่?`)) return;
    const res = await fetch(`/api/admin/menu-items/${item.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      loadAll();
    }
  };

  const visibleItems =
    selectedCategoryId === "all"
      ? items
      : items.filter((i) => i.categoryId === selectedCategoryId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1f1a17]">จัดการเมนูอาหาร</h1>
          <p className="text-xs text-[#685d54]">
            เพิ่ม แก้ไข ราคา รูปภาพ ตัวเลือกปรับแต่ง คำแปลภาษาอังกฤษ และสถานะพร้อมขาย
          </p>
        </div>

        <button
          type="button"
          id="add-menu-item-btn"
          disabled={categories.length === 0}
          onClick={() => {
            setEditingItem(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#c84b31] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#ad3c24] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          เพิ่มเมนูใหม่
        </button>
      </div>

      {/* Category Management */}
      <section className="rounded-2xl border border-[#e8ded1] bg-white p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#1f1a17]">
          <FolderPlus className="h-4 w-4 text-[#c84b31]" />
          จัดการหมวดหมู่อาหาร
        </h2>

        <form
          onSubmit={handleAddCategory}
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            required
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="ชื่อหมวดหมู่ใหม่ (ไทย) เช่น ของหวาน"
            className="h-10 min-w-[170px] flex-1 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
          />
          <div className="flex min-w-[220px] flex-1 items-center gap-1.5">
            <input
              type="text"
              value={newCategoryNameEn}
              onChange={(e) => setNewCategoryNameEn(e.target.value)}
              placeholder="Category Name (EN - ไม่บังคับ)"
              className="h-10 min-w-0 flex-1 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
            />
            <button
              type="button"
              onClick={handleTranslateNewCategory}
              disabled={translatingCat}
              title="แปลชื่อหมวดหมู่เป็นภาษาอังกฤษ"
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-[#2e6f40]/30 bg-[#faf7f2] px-2.5 text-[11px] font-bold text-[#2e6f40] hover:bg-[#eef7f0] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {translatingCat ? "..." : "แปล EN"}
            </button>
          </div>
          <input
            type="text"
            value={newCategoryDesc}
            onChange={(e) => setNewCategoryDesc(e.target.value)}
            placeholder="คำอธิบายสั้นๆ (ไม่บังคับ)"
            className="h-10 min-w-[170px] flex-1 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
          />
          <button
            type="submit"
            disabled={addingCat}
            className="h-10 rounded-xl bg-[#1f1a17] px-4 text-xs font-bold text-white hover:bg-[#332c28] disabled:opacity-60"
          >
            {addingCat ? "กำลังเพิ่ม..." : "+ เพิ่มหมวดหมู่"}
          </button>
        </form>

        <p className="mt-2 text-[11px] text-[#685d54]">
          สามารถเว้นว่างช่องภาษาอังกฤษได้ ระบบจะแปลให้อัตโนมัติทันทีเมื่อกดเพิ่มหรือบันทึกหมวดหมู่
        </p>

        {catError && (
          <p className="mt-2 text-xs font-semibold text-red-600">{catError}</p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              selectedCategoryId === "all"
                ? "bg-[#c84b31] text-white"
                : "border border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17]"
            }`}
          >
            ทั้งหมด ({items.length})
          </button>
          {categories.map((cat) => (
            <div
              key={cat.id}
              className={`inline-flex items-center gap-1 rounded-full border py-1 pl-3.5 pr-1.5 text-xs font-bold ${
                selectedCategoryId === cat.id
                  ? "border-[#c84b31] bg-[#c84b31] text-white"
                  : "border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17]"
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
              >
                {cat.name} ({cat.itemCount ?? 0})
              </button>
              <button
                type="button"
                onClick={() => openEditCategory(cat)}
                className="rounded-full p-1 hover:bg-black/10"
                aria-label={`แก้ไขหมวดหมู่ ${cat.name}`}
              >
                <Edit3 className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCategory(cat)}
                className="rounded-full p-1 hover:bg-black/10"
                aria-label={`ลบหมวดหมู่ ${cat.name}`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Menu Items List */}
      {loading ? (
        <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
          กำลังโหลดรายการอาหาร...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-[#e8ded1] bg-white p-8 text-center text-sm text-[#685d54]">
          ยังไม่มีรายการอาหารในหมวดหมู่นี้
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#e8ded1] bg-white shadow-sm"
            >
              <div>
                <div className="relative aspect-[16/10] w-full bg-[#f3ece1]">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className={`h-full w-full object-cover ${
                        item.isAvailable ? "" : "grayscale opacity-60"
                      }`}
                    />
                  ) : null}
                  <span
                    className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      item.isAvailable
                        ? "bg-[#2e6f40] text-white"
                        : "bg-stone-700 text-white"
                    }`}
                  >
                    {item.isAvailable ? "พร้อมขาย" : "ปิดชั่วคราว"}
                  </span>
                </div>

                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-[#685d54]">
                        {item.categoryName}
                      </span>
                      <h3 className="text-base font-bold text-[#1f1a17]">
                        {item.name}
                      </h3>
                      {item.nameEn && (
                        <p className="text-[11px] font-medium text-[#685d54]">
                          EN: {item.nameEn}
                        </p>
                      )}
                    </div>
                    <span className="text-lg font-bold text-[#c84b31] tabular-nums">
                      {formatBaht(item.basePrice)}
                    </span>
                  </div>

                  {item.description && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-[#685d54]">
                      {item.description}
                    </p>
                  )}

                  {item.options.length > 0 && (
                    <p className="mt-2 text-[11px] font-medium text-[#2e6f40]">
                      ตัวเลือก: {item.options.map((o) => o.name).join(" • ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[#e8ded1] bg-[#faf7f2]/50 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => handleToggleAvailability(item)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    item.isAvailable
                      ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
                      : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  {item.isAvailable ? "ปิดเมนู" : "เปิดขาย"}
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(item);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#e8ded1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item)}
                    className="rounded-lg border border-[#e8ded1] bg-white p-1.5 text-red-600 hover:bg-red-50"
                    aria-label={`ลบเมนู ${item.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <MenuFormModal
          categories={categories}
          initialItem={editingItem}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setModalOpen(false);
            loadAll();
          }}
        />
      )}

      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#e8ded1] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e8ded1] pb-3">
              <h2 className="text-base font-bold text-[#1f1a17]">
                แก้ไขหมวดหมู่: {editingCategory.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="rounded-full p-1 text-[#685d54] hover:bg-[#f3ece1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategoryEdit} className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-2">
                <span className="text-[11px] text-[#685d54]">
                  เว้นว่างได้ ระบบจะแปลให้ตอนบันทึก
                </span>
                <button
                  type="button"
                  onClick={handleTranslateEditCategory}
                  disabled={translatingCat || savingCat}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#2e6f40]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#2e6f40] hover:bg-[#eef7f0] disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {translatingCat ? "กำลังแปล..." : "แปลภาษาอังกฤษอัตโนมัติ"}
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1f1a17]">
                  ชื่อหมวดหมู่ (ไทย) *
                </label>
                <input
                  type="text"
                  required
                  value={editCatName}
                  onChange={(e) => setEditCatName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1f1a17]">
                  ชื่อหมวดหมู่ (English)
                </label>
                <input
                  type="text"
                  value={editCatNameEn}
                  onChange={(e) => setEditCatNameEn(e.target.value)}
                  placeholder="e.g. Drinks, Desserts"
                  className="mt-1 h-10 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1f1a17]">
                  คำอธิบาย (ไทย)
                </label>
                <textarea
                  rows={2}
                  value={editCatDesc}
                  onChange={(e) => setEditCatDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1f1a17]">
                  คำอธิบาย (English)
                </label>
                <textarea
                  rows={2}
                  value={editCatDescEn}
                  onChange={(e) => setEditCatDescEn(e.target.value)}
                  placeholder="English category description"
                  className="mt-1 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="rounded-xl border border-[#e8ded1] bg-white px-4 py-2 text-xs font-bold text-[#685d54] hover:bg-[#f3ece1]"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="rounded-xl bg-[#c84b31] px-4 py-2 text-xs font-bold text-white hover:bg-[#ad3c24] disabled:opacity-60"
                >
                  {savingCat ? "กำลังบันทึก..." : "บันทึกหมวดหมู่"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
