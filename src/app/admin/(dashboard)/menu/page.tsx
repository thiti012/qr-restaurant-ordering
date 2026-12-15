"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  FolderPlus,
  GripVertical,
  Plus,
  Power,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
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
  const [reorderingCats, setReorderingCats] = useState(false);
  const [reorderSavedToast, setReorderSavedToast] = useState(false);
  const [draggedCatId, setDraggedCatId] = useState<string | null>(null);
  const [dragOverCatId, setDragOverCatId] = useState<string | null>(null);

  useEffect(() => {
    if (!reorderSavedToast) return;
    const timer = setTimeout(() => setReorderSavedToast(false), 1800);
    return () => clearTimeout(timer);
  }, [reorderSavedToast]);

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
          sortOrder:
            Math.max(0, ...categories.map((c) => c.sortOrder ?? 0)) + 1,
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

  const persistCategoryOrder = async (nextOrdered: AdminCategoryItem[]) => {
    if (reorderingCats) return;
    setCatError(null);
    setReorderSavedToast(false);
    setReorderingCats(true);
    setCategories(
      nextOrdered.map((cat, idx) => ({ ...cat, sortOrder: idx + 1 })),
    );

    try {
      const res = await fetch("/api/admin/categories/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderedIds: nextOrdered.map((c) => c.id),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCatError(data.error || "ไม่สามารถบันทึกลำดับหมวดหมู่ได้");
        await loadAll();
        return;
      }
      if (Array.isArray(data.categories)) {
        setCategories(data.categories);
      }
      setReorderSavedToast(true);
    } catch {
      setCatError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อบันทึกลำดับหมวดหมู่ได้");
      await loadAll();
    } finally {
      setReorderingCats(false);
    }
  };

  const handleMoveCategory = (index: number, direction: -1 | 1) => {
    if (reorderingCats) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const next = [...categories];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    void persistCategoryOrder(next);
  };

  const handleDropCategory = (targetCatId: string) => {
    const sourceId = draggedCatId;
    setDraggedCatId(null);
    setDragOverCatId(null);
    if (!sourceId || sourceId === targetCatId || reorderingCats) return;
    const fromIdx = categories.findIndex((c) => c.id === sourceId);
    const toIdx = categories.findIndex((c) => c.id === targetCatId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const next = [...categories];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void persistCategoryOrder(next);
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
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
            <span className="text-[11px] text-[#685d54]">
              จัดลำดับหมวดหมู่ (ลากวางหรือกด ↑/↓) — หมวด #1 จะแสดงบนสุดในหน้า
              &quot;ทั้งหมด&quot; ของลูกค้า
            </span>
          </div>

          {reorderingCats ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
              กำลังบันทึกลำดับ...
            </span>
          ) : reorderSavedToast ? (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
              บันทึกลำดับแล้ว
            </span>
          ) : null}
        </div>

        <div className="mt-2.5 space-y-1.5">
          {categories.map((cat, idx) => {
            const isSelected = selectedCategoryId === cat.id;
            const isDragging = draggedCatId === cat.id;
            const isDragOver = dragOverCatId === cat.id;

            return (
              <div
                key={cat.id}
                draggable={!reorderingCats}
                onDragStart={(e) => {
                  setDraggedCatId(cat.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggedCatId && draggedCatId !== cat.id) {
                    setDragOverCatId(cat.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverCatId === cat.id) {
                    setDragOverCatId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropCategory(cat.id);
                }}
                onDragEnd={() => {
                  setDraggedCatId(null);
                  setDragOverCatId(null);
                }}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                  isDragOver
                    ? "border-[#d9822b] bg-amber-50/80"
                    : isSelected
                      ? "border-[#c84b31] bg-[#c84b31]/[0.06]"
                      : "border-[#e8ded1] bg-[#faf7f2] hover:bg-[#f3ece1]/70"
                } ${isDragging ? "opacity-50" : ""}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <GripVertical
                    className="h-4 w-4 shrink-0 cursor-grab text-[#685d54]"
                    aria-hidden="true"
                  />
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      idx === 0
                        ? "bg-[#c84b31] text-white"
                        : "bg-white text-[#685d54] ring-1 ring-[#e8ded1]"
                    }`}
                  >
                    #{idx + 1}
                    {idx === 0 ? " บนสุด" : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`min-w-0 flex-1 truncate text-left font-bold ${
                      isSelected ? "text-[#c84b31]" : "text-[#1f1a17]"
                    }`}
                  >
                    <span>{cat.name}</span>
                    {cat.nameEn && (
                      <span className="ml-1.5 font-normal text-[#685d54]">
                        ({cat.nameEn})
                      </span>
                    )}
                    <span className="ml-1.5 text-[11px] font-semibold text-[#685d54]">
                      ({cat.itemCount ?? 0} เมนู)
                    </span>
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0 || reorderingCats}
                    onClick={() => handleMoveCategory(idx, -1)}
                    aria-label={`เลื่อนขึ้น ${cat.name}`}
                    className="rounded-lg border border-[#e8ded1] bg-white p-1.5 text-[#1f1a17] hover:bg-[#f3ece1] disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === categories.length - 1 || reorderingCats}
                    onClick={() => handleMoveCategory(idx, 1)}
                    aria-label={`เลื่อนลง ${cat.name}`}
                    className="rounded-lg border border-[#e8ded1] bg-white p-1.5 text-[#1f1a17] hover:bg-[#f3ece1] disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditCategory(cat)}
                    className="rounded-lg border border-[#e8ded1] bg-white p-1.5 text-[#685d54] hover:bg-[#f3ece1] hover:text-[#1f1a17]"
                    aria-label={`แก้ไขหมวดหมู่ ${cat.name}`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat)}
                    className="rounded-lg border border-[#e8ded1] bg-white p-1.5 text-red-600 hover:bg-red-50"
                    aria-label={`ลบหมวดหมู่ ${cat.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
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
