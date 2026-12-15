"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Minus,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type { AdminCategoryItem, AdminMenuItem } from "./MenuFormModal";
import type { EditableOptionGroup, EditableOptionValue } from "./OptionGroupEditor";
import type { OrderDTO } from "@/lib/order-types";
import { formatBaht } from "@/lib/pricing";
import type { AdminBillItemInput } from "@/lib/validators/order";

export interface BillPickerOptionValue extends EditableOptionValue {
  id: string;
}

export interface BillPickerOptionGroup
  extends Omit<EditableOptionGroup, "values"> {
  id: string;
  values: BillPickerOptionValue[];
}

export interface BillPickerMenuItem extends Omit<AdminMenuItem, "options"> {
  options: BillPickerOptionGroup[];
}

interface DraftBillItem {
  draftId: string;
  kind: "existing" | "menu" | "custom";
  orderItemId?: string;
  menuItemId?: string;
  name: string;
  nameEn?: string | null;
  unitPrice: number;
  originalUnitPrice: number;
  unitPriceOverride?: number | null;
  isEdited?: boolean;
  quantity: number;
  specialInstructions: string;
  optionValueIds: string[];
  optionsSummary: string[];
}

function buildDefaultOptionSelections(
  menuItem: BillPickerMenuItem,
): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const group of menuItem.options) {
    const availableVals = group.values.filter((v) => v.isAvailable);
    const defaults = availableVals.filter((v) => v.isDefault).map((v) => v.id);
    if (group.selectionType === "single") {
      if (defaults.length > 0) {
        map[group.id] = [defaults[0]];
      } else if (group.isRequired && availableVals.length > 0) {
        map[group.id] = [availableVals[0].id];
      } else {
        map[group.id] = [];
      }
    } else {
      map[group.id] = defaults.slice(0, group.maxSelect);
    }
  }
  return map;
}

function buildInitialSelectionsForDraft(
  menuItem: BillPickerMenuItem,
  existingOptionValueIds: string[],
): Record<string, string[]> {
  const existingSet = new Set(existingOptionValueIds);
  const map: Record<string, string[]> = {};

  for (const group of menuItem.options) {
    const availableVals = group.values.filter((v) => v.isAvailable);
    const matched = group.values
      .filter((v) => existingSet.has(v.id))
      .map((v) => v.id);

    if (group.selectionType === "single") {
      if (matched.length > 0) {
        map[group.id] = [matched[0]];
      } else if (group.isRequired) {
        const defaults = availableVals.filter((v) => v.isDefault);
        if (defaults.length > 0) {
          map[group.id] = [defaults[0].id];
        } else if (availableVals.length > 0) {
          map[group.id] = [availableVals[0].id];
        } else if (group.values.length > 0) {
          map[group.id] = [group.values[0].id];
        } else {
          map[group.id] = [];
        }
      } else {
        map[group.id] = [];
      }
    } else {
      const clamped = matched.slice(0, group.maxSelect);
      if (group.isRequired && clamped.length === 0) {
        const defaults = availableVals
          .filter((v) => v.isDefault)
          .map((v) => v.id);
        if (defaults.length > 0) {
          map[group.id] = defaults.slice(0, group.maxSelect);
        } else if (availableVals.length > 0) {
          map[group.id] = [availableVals[0].id];
        } else {
          map[group.id] = [];
        }
      } else {
        map[group.id] = clamped;
      }
    }
  }

  return map;
}

function calculateMenuOptionsPrice(
  menuItem: BillPickerMenuItem,
  selections: Record<string, string[]>,
  symbol: string,
): {
  selectedIds: string[];
  optionsSummary: string[];
  unitPrice: number;
} {
  const selectedIds: string[] = [];
  const optionsSummary: string[] = [];
  let optionsTotal = 0;

  for (const group of menuItem.options) {
    const chosenIds = selections[group.id] ?? [];
    for (const vid of chosenIds) {
      const val = group.values.find((v) => v.id === vid);
      if (val) {
        selectedIds.push(val.id);
        optionsTotal += val.priceDelta;
        optionsSummary.push(
          `${val.name}${
            val.priceDelta > 0
              ? ` (+${formatBaht(val.priceDelta, symbol)})`
              : ""
          }`,
        );
      }
    }
  }

  return {
    selectedIds,
    optionsSummary,
    unitPrice: menuItem.basePrice + optionsTotal,
  };
}

let draftIdSequence = 0;

function nextDraftId(prefix: string): string {
  draftIdSequence += 1;
  return `${prefix}-${draftIdSequence}`;
}

export function OrderBillModal({
  order,
  mode,
  categories,
  menuItems,
  onClose,
  onSaved,
}: {
  order: OrderDTO;
  mode: "complete" | "edit";
  categories: AdminCategoryItem[];
  menuItems: BillPickerMenuItem[];
  onClose: () => void;
  onSaved: (updatedOrder: OrderDTO, openPrintAfter: boolean) => void;
}) {
  const symbol = order.currencySymbol ?? "฿";

  const [draftItems, setDraftItems] = useState<DraftBillItem[]>(() =>
    order.items.map((item) => {
      const effectiveUnit = item.isComped ? 0 : item.unitPriceSnapshot;
      return {
        draftId: `existing-${item.id}`,
        kind: "existing",
        orderItemId: item.id,
        menuItemId: item.menuItemId ?? undefined,
        name: item.itemNameSnapshot,
        nameEn: item.itemNameEnSnapshot ?? null,
        unitPrice: effectiveUnit,
        originalUnitPrice: item.unitPriceSnapshot,
        unitPriceOverride: item.isComped ? 0 : null,
        isEdited: Boolean(item.isComped),
        quantity: item.quantity,
        specialInstructions: item.specialInstructions ?? "",
        optionValueIds: item.options
          .map((o) => o.optionValueId)
          .filter((v): v is string => Boolean(v)),
        optionsSummary: item.options.map(
          (o) =>
            `${o.valueNameSnapshot}${
              o.priceDeltaSnapshot > 0
                ? ` (+${formatBaht(o.priceDeltaSnapshot, symbol)})`
                : ""
            }`,
        ),
      };
    }),
  );

  const [discountInput, setDiscountInput] = useState(
    order.discountAmount > 0 ? String(order.discountAmount) : "0",
  );
  const [adjustmentNote, setAdjustmentNote] = useState(
    order.adjustmentNote ?? "",
  );

  // Add / Swap panel state
  const [addTab, setAddTab] = useState<"menu" | "custom">("menu");
  const [menuSearch, setMenuSearch] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string>("all");
  const [swapTargetDraftId, setSwapTargetDraftId] = useState<string | null>(
    null,
  );

  // Item editor state (for "แก้ไขเพิ่มเติม")
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editScope, setEditScope] = useState<"all" | "split">("all");
  const [editSplitQty, setEditSplitQty] = useState<number>(1);
  const [editName, setEditName] = useState("");
  const [editOptionSelections, setEditOptionSelections] = useState<
    Record<string, string[]>
  >({});
  const [editUnitPriceInput, setEditUnitPriceInput] = useState("0");
  const [editPriceManuallyTouched, setEditPriceManuallyTouched] =
    useState(false);
  const [editSpecialNote, setEditSpecialNote] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const editPanelRef = useRef<HTMLDivElement | null>(null);

  // Inline option configurator for menu items that have options
  const [configuringMenuItem, setConfiguringMenuItem] =
    useState<BillPickerMenuItem | null>(null);
  const [optionSelections, setOptionSelections] = useState<
    Record<string, string[]>
  >({});
  const [configSpecialNote, setConfigSpecialNote] = useState("");
  const [configError, setConfigError] = useState<string | null>(null);

  // Custom free-form item form state
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("10");
  const [customQty, setCustomQty] = useState("1");
  const [customNote, setCustomNote] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const swapTargetItem = useMemo(
    () => draftItems.find((i) => i.draftId === swapTargetDraftId) ?? null,
    [draftItems, swapTargetDraftId],
  );

  const editingItem = useMemo(
    () => draftItems.find((i) => i.draftId === editingDraftId) ?? null,
    [draftItems, editingDraftId],
  );

  const editingMenuItem = useMemo(() => {
    if (!editingItem?.menuItemId) return null;
    return menuItems.find((m) => m.id === editingItem.menuItemId) ?? null;
  }, [editingItem, menuItems]);

  const editingCalculatedMenu = useMemo(() => {
    if (!editingMenuItem || editingMenuItem.options.length === 0) return null;
    return calculateMenuOptionsPrice(
      editingMenuItem,
      editOptionSelections,
      symbol,
    );
  }, [editingMenuItem, editOptionSelections, symbol]);

  const filteredMenuItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCatId !== "all" && item.categoryId !== selectedCatId) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.nameEn ?? "").toLowerCase().includes(q)
      );
    });
  }, [menuItems, selectedCatId, menuSearch]);

  const subtotalAmount = useMemo(() => {
    return draftItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    );
  }, [draftItems]);

  const parsedDiscount = Math.max(0, Number.parseFloat(discountInput) || 0);
  const clampedDiscount = Math.min(parsedDiscount, subtotalAmount);
  const grandTotal = Math.max(0, subtotalAmount - clampedDiscount);

  const handleOpenItemEditor = (item: DraftBillItem) => {
    setSwapTargetDraftId(null);
    setConfiguringMenuItem(null);
    setError(null);
    setEditError(null);
    setEditingDraftId(item.draftId);
    setEditScope("all");
    setEditSplitQty(1);
    setEditName(item.name);
    setEditUnitPriceInput(String(item.unitPrice));
    setEditPriceManuallyTouched(item.unitPriceOverride != null);
    setEditSpecialNote(item.specialInstructions);

    const matchedMenu = item.menuItemId
      ? menuItems.find((m) => m.id === item.menuItemId)
      : undefined;
    if (matchedMenu && matchedMenu.options.length > 0) {
      setEditOptionSelections(
        buildInitialSelectionsForDraft(matchedMenu, item.optionValueIds),
      );
    } else {
      setEditOptionSelections({});
    }

    setTimeout(() => {
      editPanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 40);
  };

  const handleToggleEditOption = (
    group: BillPickerOptionGroup,
    valueId: string,
  ) => {
    setEditError(null);
    const current = editOptionSelections[group.id] ?? [];
    let nextGroupVals: string[];

    if (group.selectionType === "single") {
      if (current.includes(valueId) && !group.isRequired) {
        nextGroupVals = [];
      } else {
        nextGroupVals = [valueId];
      }
    } else if (current.includes(valueId)) {
      nextGroupVals = current.filter((v) => v !== valueId);
    } else {
      if (current.length >= group.maxSelect) {
        setEditError(
          `"${group.name}" เลือกได้สูงสุด ${group.maxSelect} รายการ`,
        );
        return;
      }
      nextGroupVals = [...current, valueId];
    }

    const nextSelections = {
      ...editOptionSelections,
      [group.id]: nextGroupVals,
    };
    setEditOptionSelections(nextSelections);

    if (editingMenuItem && !editPriceManuallyTouched) {
      const calc = calculateMenuOptionsPrice(
        editingMenuItem,
        nextSelections,
        symbol,
      );
      setEditUnitPriceInput(String(calc.unitPrice));
    }
  };

  const handleAdjustEditPriceDelta = (delta: number) => {
    const current = Number.parseFloat(editUnitPriceInput);
    const base = Number.isFinite(current) ? current : 0;
    const next = Math.max(0, Math.round((base + delta) * 100) / 100);
    setEditUnitPriceInput(String(next));
    setEditPriceManuallyTouched(true);
  };

  const handleQuickEditNoteChip = (preset: string) => {
    const trimmed = editSpecialNote.trim();
    if (!trimmed) {
      setEditSpecialNote(preset);
      return;
    }
    if (trimmed === preset) {
      setEditSpecialNote("");
      return;
    }
    if (!trimmed.includes(preset)) {
      setEditSpecialNote(`${trimmed}, ${preset}`);
    }
  };

  const handleSaveItemEdit = () => {
    if (!editingItem) return;
    setEditError(null);

    const parsedPrice = Number.parseFloat(editUnitPriceInput);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setEditError("ราคาต่อชิ้นต้องเป็นตัวเลขที่ไม่ติดลบ");
      return;
    }

    let updatedEntry: DraftBillItem;

    if (editingMenuItem && editingMenuItem.options.length > 0) {
      for (const group of editingMenuItem.options) {
        const chosen = editOptionSelections[group.id] ?? [];
        if (group.isRequired && chosen.length === 0) {
          setEditError(`กรุณาเลือก "${group.name}"`);
          return;
        }
      }

      const calc = calculateMenuOptionsPrice(
        editingMenuItem,
        editOptionSelections,
        symbol,
      );
      const hasOverride = Math.abs(parsedPrice - calc.unitPrice) >= 0.005;

      updatedEntry = {
        ...editingItem,
        kind: "menu",
        menuItemId: editingMenuItem.id,
        name: editingMenuItem.name,
        nameEn: editingMenuItem.nameEn,
        unitPrice: parsedPrice,
        originalUnitPrice: calc.unitPrice,
        unitPriceOverride: hasOverride ? parsedPrice : null,
        isEdited: true,
        specialInstructions: editSpecialNote.trim(),
        optionValueIds: calc.selectedIds,
        optionsSummary: calc.optionsSummary,
      };
    } else if (editingItem.kind === "custom") {
      const trimmedName = editName.trim();
      if (!trimmedName) {
        setEditError("กรุณาระบุชื่อรายการ");
        return;
      }
      updatedEntry = {
        ...editingItem,
        kind: "custom",
        name: trimmedName,
        unitPrice: parsedPrice,
        originalUnitPrice: parsedPrice,
        unitPriceOverride: null,
        isEdited: true,
        specialInstructions: editSpecialNote.trim(),
      };
    } else {
      const hasOverride =
        Math.abs(parsedPrice - editingItem.originalUnitPrice) >= 0.005;
      updatedEntry = {
        ...editingItem,
        unitPrice: parsedPrice,
        unitPriceOverride: hasOverride ? parsedPrice : null,
        isEdited: true,
        specialInstructions: editSpecialNote.trim(),
      };
    }

    if (
      editingItem.quantity > 1 &&
      editScope === "split" &&
      editSplitQty >= 1 &&
      editSplitQty < editingItem.quantity
    ) {
      const remainQty = editingItem.quantity - editSplitQty;
      setDraftItems((prev) =>
        prev.flatMap((d) =>
          d.draftId === editingItem.draftId
            ? [
                { ...d, quantity: remainQty },
                {
                  ...updatedEntry,
                  draftId: nextDraftId("edited"),
                  quantity: editSplitQty,
                },
              ]
            : [d],
        ),
      );
    } else {
      setDraftItems((prev) =>
        prev.map((d) =>
          d.draftId === editingItem.draftId
            ? { ...updatedEntry, draftId: d.draftId, quantity: d.quantity }
            : d,
        ),
      );
    }

    setEditingDraftId(null);
    setEditError(null);
  };

  const handleApplyMenuEntryToDraft = (
    menuItem: BillPickerMenuItem,
    selectedValueIds: string[],
    optionsSummary: string[],
    unitPrice: number,
    specialNote: string,
  ) => {
    const newDraft: DraftBillItem = {
      draftId: nextDraftId(`menu-${menuItem.id}`),
      kind: "menu",
      menuItemId: menuItem.id,
      name: menuItem.name,
      nameEn: menuItem.nameEn,
      unitPrice,
      originalUnitPrice: unitPrice,
      unitPriceOverride: null,
      quantity: 1,
      specialInstructions: specialNote.trim(),
      optionValueIds: selectedValueIds,
      optionsSummary,
    };

    if (swapTargetDraftId) {
      setDraftItems((prev) =>
        prev.map((d) =>
          d.draftId === swapTargetDraftId
            ? { ...newDraft, quantity: d.quantity }
            : d,
        ),
      );
      setSwapTargetDraftId(null);
    } else {
      setDraftItems((prev) => {
        const keySig = [...selectedValueIds].sort().join(",");
        const existingIdx = prev.findIndex(
          (d) =>
            d.kind === "menu" &&
            d.menuItemId === menuItem.id &&
            d.unitPriceOverride == null &&
            !d.specialInstructions &&
            !specialNote.trim() &&
            [...d.optionValueIds].sort().join(",") === keySig,
        );
        if (existingIdx >= 0) {
          return prev.map((d, idx) =>
            idx === existingIdx ? { ...d, quantity: d.quantity + 1 } : d,
          );
        }
        return [...prev, newDraft];
      });
    }

    setConfiguringMenuItem(null);
    setConfigSpecialNote("");
    setConfigError(null);
  };

  const handleSelectMenuItem = (item: BillPickerMenuItem) => {
    setError(null);
    setEditingDraftId(null);
    if (item.options.length === 0) {
      handleApplyMenuEntryToDraft(item, [], [], item.basePrice, "");
      return;
    }
    setConfiguringMenuItem(item);
    setOptionSelections(buildDefaultOptionSelections(item));
    setConfigSpecialNote("");
    setConfigError(null);
  };

  const toggleOptionChoice = (
    group: BillPickerOptionGroup,
    valueId: string,
  ) => {
    setConfigError(null);
    setOptionSelections((prev) => {
      const current = prev[group.id] ?? [];
      if (group.selectionType === "single") {
        if (current.includes(valueId) && !group.isRequired) {
          return { ...prev, [group.id]: [] };
        }
        return { ...prev, [group.id]: [valueId] };
      }
      if (current.includes(valueId)) {
        return { ...prev, [group.id]: current.filter((v) => v !== valueId) };
      }
      if (current.length >= group.maxSelect) {
        setConfigError(
          `"${group.name}" เลือกได้สูงสุด ${group.maxSelect} รายการ`,
        );
        return prev;
      }
      return { ...prev, [group.id]: [...current, valueId] };
    });
  };

  const handleConfirmConfiguredItem = () => {
    if (!configuringMenuItem) return;

    for (const group of configuringMenuItem.options) {
      const chosenIds = optionSelections[group.id] ?? [];
      if (group.isRequired && chosenIds.length === 0) {
        setConfigError(`กรุณาเลือก "${group.name}"`);
        return;
      }
    }

    const calc = calculateMenuOptionsPrice(
      configuringMenuItem,
      optionSelections,
      symbol,
    );

    handleApplyMenuEntryToDraft(
      configuringMenuItem,
      calc.selectedIds,
      calc.optionsSummary,
      calc.unitPrice,
      configSpecialNote,
    );
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = customName.trim();
    if (!trimmedName) {
      setError("กรุณาระบุชื่อรายการพิเศษ");
      return;
    }
    const unitPrice = Number.parseFloat(customPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      setError("ราคาต่อหน่วยต้องเป็นตัวเลขที่ไม่ติดลบ");
      return;
    }
    const qty = Math.max(1, Number.parseInt(customQty, 10) || 1);

    const newCustom: DraftBillItem = {
      draftId: nextDraftId("custom"),
      kind: "custom",
      name: trimmedName,
      unitPrice,
      originalUnitPrice: unitPrice,
      unitPriceOverride: null,
      quantity: qty,
      specialInstructions: customNote.trim(),
      optionValueIds: [],
      optionsSummary: [],
    };

    if (swapTargetDraftId) {
      setDraftItems((prev) =>
        prev.map((d) => (d.draftId === swapTargetDraftId ? newCustom : d)),
      );
      setSwapTargetDraftId(null);
    } else {
      setDraftItems((prev) => [...prev, newCustom]);
    }

    setCustomName("");
    setCustomPrice("10");
    setCustomQty("1");
    setCustomNote("");
  };

  const handleSubmit = async (openPrintAfter: boolean) => {
    if (saving) return;
    if (draftItems.length === 0) {
      setError("บิลต้องมีอย่างน้อย 1 รายการ");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payloadItems: AdminBillItemInput[] = draftItems.map((item) => {
        if (item.kind === "existing" && item.orderItemId) {
          return {
            kind: "existing",
            orderItemId: item.orderItemId,
            unitPriceOverride: item.unitPriceOverride ?? null,
            quantity: item.quantity,
            isComped: false,
            compReason: null,
            specialInstructions: item.specialInstructions.trim() || null,
          };
        }
        if (item.kind === "menu" && item.menuItemId) {
          return {
            kind: "menu",
            menuItemId: item.menuItemId,
            optionValueIds: item.optionValueIds,
            unitPriceOverride: item.unitPriceOverride ?? null,
            quantity: item.quantity,
            isComped: false,
            compReason: null,
            specialInstructions: item.specialInstructions.trim() || null,
          };
        }
        return {
          kind: "custom",
          name: item.name,
          nameEn: item.nameEn ?? null,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          isComped: false,
          compReason: null,
          specialInstructions: item.specialInstructions.trim() || null,
        };
      });

      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: payloadItems,
          discountAmount: clampedDiscount,
          adjustmentNote: adjustmentNote.trim() || null,
          completeOrder: mode === "complete",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "ไม่สามารถบันทึกบิลได้ กรุณาลองใหม่");
        setSaving(false);
        return;
      }

      onSaved(data.order, openPrintAfter);
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      setSaving(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[#e8ded1] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e8ded1] bg-[#faf7f2] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[#1f1a17] sm:text-lg">
              {mode === "complete"
                ? `ตรวจสอบและสรุปบิลก่อนปิดออเดอร์ #${order.orderNumber}`
                : `แก้ไขบิลย้อนหลัง #${order.orderNumber}`}
            </h2>
            <p className="text-xs text-[#685d54]">
              {order.tableNumber ? `โต๊ะ ${order.tableNumber}` : "ไม่ระบุโต๊ะ"}
              {order.customerName ? ` • ${order.customerName}` : ""} •
              สามารถเพิ่มอาหาร/เครื่องดื่ม แก้ไขตัวเลือก/Add-on เปลี่ยนเมนู หรือใส่ส่วนลดก่อนบันทึกได้
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างแก้ไขบิล"
            className="rounded-full p-1.5 text-[#685d54] hover:bg-[#e8ded1]/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
          {/* Left: Current Bill Items & Discount */}
          <div className="flex flex-col justify-between border-b border-[#e8ded1] p-5 lg:col-span-7 lg:overflow-y-auto lg:border-b-0 lg:border-r">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#1f1a17]">
                  รายการในบิล ({draftItems.reduce((a, i) => a + i.quantity, 0)}{" "}
                  รายการ)
                </h3>
                {swapTargetItem && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-900">
                    กำลังเลือกเมนูใหม่แทน &quot;{swapTargetItem.name}&quot;
                    <button
                      type="button"
                      onClick={() => setSwapTargetDraftId(null)}
                      className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] hover:bg-amber-300"
                    >
                      ยกเลิก
                    </button>
                  </span>
                )}
              </div>

              {draftItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#e8ded1] bg-[#faf7f2] p-6 text-center text-xs text-[#685d54]">
                  ยังไม่มีรายการในบิล กรุณาเลือกเมนูหรือเพิ่มรายการจากด้านขวา
                </div>
              ) : (
                <div className="space-y-2.5">
                  {draftItems.map((item) => {
                    const effectiveTotal = item.unitPrice * item.quantity;
                    const isSwappingThis = swapTargetDraftId === item.draftId;
                    const isEditingThis = editingDraftId === item.draftId;

                    return (
                      <div
                        key={item.draftId}
                        className={`rounded-2xl border p-3 transition ${
                          isSwappingThis
                            ? "border-[#d9822b] bg-amber-50/70"
                            : isEditingThis
                              ? "border-[#c84b31] bg-[#c84b31]/[0.04]"
                              : "border-[#e8ded1] bg-[#faf7f2]"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-[#1f1a17]">
                                {item.name}
                              </span>
                              {item.kind === "custom" && (
                                <span className="rounded-full bg-[#1f1a17]/10 px-2 py-0.5 text-[10px] font-semibold text-[#1f1a17]">
                                  รายการพิเศษ
                                </span>
                              )}
                              {item.kind === "menu" && !item.isEdited && (
                                <span className="rounded-full bg-[#c84b31]/10 px-2 py-0.5 text-[10px] font-semibold text-[#c84b31]">
                                  เพิ่มใหม่
                                </span>
                              )}
                              {item.isEdited && (
                                <span className="rounded-full bg-[#c84b31]/15 px-2 py-0.5 text-[10px] font-bold text-[#c84b31]">
                                  แก้ไขแล้ว
                                </span>
                              )}
                            </div>

                            {item.optionsSummary.length > 0 && (
                              <p className="mt-0.5 text-[11px] text-[#685d54]">
                                {item.optionsSummary.join(" • ")}
                              </p>
                            )}
                            {item.specialInstructions && (
                              <p className="mt-0.5 text-[11px] text-[#c84b31]">
                                หมายเหตุ: {item.specialInstructions}
                              </p>
                            )}
                          </div>

                          <div className="text-right tabular-nums">
                            <p className="text-sm font-bold text-[#1f1a17]">
                              {formatBaht(effectiveTotal, symbol)}
                            </p>
                            <p className="text-[10px] text-[#685d54]">
                              {formatBaht(item.unitPrice, symbol)} / ชิ้น
                            </p>
                          </div>
                        </div>

                        {/* Item controls */}
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#e8ded1]/70 pt-2">
                          <div className="inline-flex items-center gap-1 rounded-xl border border-[#e8ded1] bg-white p-0.5">
                            <button
                              type="button"
                              aria-label="ลดจำนวน"
                              onClick={() =>
                                setDraftItems((prev) =>
                                  prev.map((d) =>
                                    d.draftId === item.draftId
                                      ? {
                                          ...d,
                                          quantity: Math.max(1, d.quantity - 1),
                                        }
                                      : d,
                                  ),
                                )
                              }
                              className="rounded-lg p-1 text-[#1f1a17] hover:bg-[#f3ece1]"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[24px] text-center text-xs font-bold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="เพิ่มจำนวน"
                              onClick={() =>
                                setDraftItems((prev) =>
                                  prev.map((d) =>
                                    d.draftId === item.draftId
                                      ? {
                                          ...d,
                                          quantity: Math.min(99, d.quantity + 1),
                                        }
                                      : d,
                                  ),
                                )
                              }
                              className="rounded-lg p-1 text-[#1f1a17] hover:bg-[#f3ece1]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setAddTab("menu");
                                setConfiguringMenuItem(null);
                                setEditingDraftId(null);
                                setSwapTargetDraftId((prev) =>
                                  prev === item.draftId ? null : item.draftId,
                                );
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                                isSwappingThis
                                  ? "border-[#d9822b] bg-[#d9822b] text-white"
                                  : "border-[#e8ded1] bg-white text-[#1f1a17] hover:bg-[#f3ece1]"
                              }`}
                            >
                              <ArrowLeftRight className="h-3 w-3" />
                              เปลี่ยนเมนู
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingThis) {
                                  setEditingDraftId(null);
                                  setEditError(null);
                                } else {
                                  handleOpenItemEditor(item);
                                }
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                isEditingThis
                                  ? "border-[#c84b31] bg-[#c84b31] text-white"
                                  : "border-[#e8ded1] bg-white text-[#c84b31] hover:bg-[#c84b31]/5"
                              }`}
                            >
                              <SlidersHorizontal className="h-3 w-3" />
                              แก้ไขเพิ่มเติม
                            </button>

                            <button
                              type="button"
                              aria-label={`ลบ ${item.name}`}
                              onClick={() => {
                                if (swapTargetDraftId === item.draftId) {
                                  setSwapTargetDraftId(null);
                                }
                                if (editingDraftId === item.draftId) {
                                  setEditingDraftId(null);
                                }
                                setDraftItems((prev) =>
                                  prev.filter(
                                    (d) => d.draftId !== item.draftId,
                                  ),
                                );
                              }}
                              className="rounded-lg border border-[#e8ded1] bg-white p-1.5 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Discount, Note & Totals */}
            <div className="mt-5 space-y-3 border-t border-[#e8ded1] pt-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-[#1f1a17]">
                    ส่วนลดท้ายบิล (บาท)
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      className="h-9 w-24 rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-2.5 text-sm font-bold tabular-nums"
                    />
                    {[0, 10, 20, 50].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDiscountInput(String(preset))}
                        className="h-9 rounded-xl border border-[#e8ded1] bg-white px-2.5 text-[11px] font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
                      >
                        {preset === 0 ? "฿0" : `-${preset}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1f1a17]">
                    หมายเหตุการแก้ไขบิล (ไม่บังคับ)
                  </label>
                  <input
                    type="text"
                    value={adjustmentNote}
                    onChange={(e) => setAdjustmentNote(e.target.value)}
                    placeholder="เช่น เพิ่มน้ำแข็ง / แก้เมนูทำผิด"
                    className="mt-1 h-9 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-[#faf7f2] p-3.5 text-xs">
                <div className="flex justify-between text-[#685d54]">
                  <span>รวมรายการ</span>
                  <span className="font-semibold tabular-nums">
                    {formatBaht(subtotalAmount, symbol)}
                  </span>
                </div>
                {clampedDiscount > 0 && (
                  <div className="mt-1 flex justify-between text-[#c84b31]">
                    <span>ส่วนลดท้ายบิล</span>
                    <span className="font-semibold tabular-nums">
                      -{formatBaht(clampedDiscount, symbol)}
                    </span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between border-t border-[#e8ded1] pt-2 text-base font-bold text-[#1f1a17]">
                  <span>ยอดสุทธิ</span>
                  <span className="text-xl text-[#c84b31] tabular-nums">
                    {formatBaht(grandTotal, symbol)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Item Editor OR Add Menu / Custom Item Picker */}
          <div className="flex flex-col bg-[#faf7f2]/70 p-5 lg:col-span-5 lg:overflow-y-auto">
            <div className="inline-flex rounded-xl border border-[#e8ded1] bg-white p-1">
              <button
                type="button"
                onClick={() => {
                  setAddTab("menu");
                  setConfiguringMenuItem(null);
                  setEditingDraftId(null);
                }}
                className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
                  !editingItem && addTab === "menu"
                    ? "bg-[#c84b31] text-white"
                    : "text-[#685d54] hover:text-[#1f1a17]"
                }`}
              >
                เพิ่มจากเมนูร้าน
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddTab("custom");
                  setConfiguringMenuItem(null);
                  setEditingDraftId(null);
                }}
                className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
                  !editingItem && addTab === "custom"
                    ? "bg-[#c84b31] text-white"
                    : "text-[#685d54] hover:text-[#1f1a17]"
                }`}
              >
                รายการพิเศษ (กำหนดราคาเอง)
              </button>
            </div>

            {editingItem ? (
              <div
                ref={editPanelRef}
                className="mt-4 flex-1 space-y-3 rounded-2xl border border-[#c84b31]/35 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2 border-b border-[#e8ded1] pb-2.5">
                  <div>
                    <p className="text-sm font-bold text-[#1f1a17]">
                      แก้ไขเพิ่มเติม: {editingItem.name}
                    </p>
                    <p className="text-[11px] text-[#685d54]">
                      ปรับตัวเลือก Add-on หรือแก้ไขราคาต่อชิ้นเมื่อทำรายการผิดพลาด
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDraftId(null);
                      setEditError(null);
                    }}
                    className="rounded-lg border border-[#e8ded1] px-2.5 py-1 text-[11px] font-bold text-[#685d54] hover:bg-[#f3ece1]"
                  >
                    ย้อนกลับ
                  </button>
                </div>

                {editingItem.quantity > 1 && (
                  <div className="rounded-xl border border-[#e8ded1] bg-[#faf7f2] p-2.5">
                    <p className="text-[11px] font-bold text-[#1f1a17]">
                      จำนวนในรายการนี้มี {editingItem.quantity} ชิ้น — ต้องการแก้ไขอย่างไร?
                    </p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditScope("all")}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                          editScope === "all"
                            ? "border-[#c84b31] bg-[#c84b31] text-white"
                            : "border-[#e8ded1] bg-white text-[#1f1a17]"
                        }`}
                      >
                        แก้ทั้งหมด ({editingItem.quantity} ชิ้น)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditScope("split")}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                          editScope === "split"
                            ? "border-[#c84b31] bg-[#c84b31] text-white"
                            : "border-[#e8ded1] bg-white text-[#1f1a17]"
                        }`}
                      >
                        แยกออกมาแก้บางชิ้น
                      </button>
                    </div>
                    {editScope === "split" && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px]">
                        <span className="font-semibold text-[#685d54]">
                          แยกมาแก้ (คงเดิม {editingItem.quantity - editSplitQty} ชิ้น):
                        </span>
                        <div className="inline-flex items-center gap-1 rounded-lg border border-[#e8ded1] p-0.5">
                          <button
                            type="button"
                            aria-label="ลดจำนวนที่แยก"
                            onClick={() =>
                              setEditSplitQty((q) => Math.max(1, q - 1))
                            }
                            className="rounded p-1 hover:bg-[#f3ece1]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[24px] text-center font-bold tabular-nums">
                            {editSplitQty}
                          </span>
                          <button
                            type="button"
                            aria-label="เพิ่มจำนวนที่แยก"
                            onClick={() =>
                              setEditSplitQty((q) =>
                                Math.min(editingItem.quantity - 1, q + 1),
                              )
                            }
                            className="rounded p-1 hover:bg-[#f3ece1]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
                  {editingItem.kind === "custom" && (
                    <div>
                      <label className="block text-xs font-bold text-[#1f1a17]">
                        ชื่อรายการพิเศษ *
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="mt-1 h-9 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs font-semibold"
                      />
                    </div>
                  )}

                  {editingMenuItem && editingMenuItem.options.length > 0 && (
                    <div className="space-y-2.5">
                      {editingMenuItem.options.map((group) => {
                        const selectedIds = editOptionSelections[group.id] ?? [];
                        return (
                          <div key={group.id}>
                            <p className="text-xs font-bold text-[#1f1a17]">
                              {group.name}{" "}
                              {group.isRequired && (
                                <span className="text-[#c84b31]">*</span>
                              )}
                            </p>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {group.values.map((val) => {
                                const active = selectedIds.includes(val.id);
                                return (
                                  <button
                                    key={val.id}
                                    type="button"
                                    onClick={() =>
                                      handleToggleEditOption(group, val.id)
                                    }
                                    className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                                      active
                                        ? "border-[#c84b31] bg-[#c84b31] text-white"
                                        : "border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17] hover:bg-[#f3ece1]"
                                    }`}
                                  >
                                    {val.name}
                                    {val.priceDelta > 0
                                      ? ` +${formatBaht(val.priceDelta, symbol)}`
                                      : ""}
                                    {!val.isAvailable ? " (หมด)" : ""}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="rounded-xl border border-[#e8ded1] bg-[#faf7f2] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[#1f1a17]">
                        ราคาต่อชิ้น ({symbol})
                      </label>
                      {editingCalculatedMenu ? (
                        Math.abs(
                          (Number.parseFloat(editUnitPriceInput) || 0) -
                            editingCalculatedMenu.unitPrice,
                        ) >= 0.005 && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditUnitPriceInput(
                                String(editingCalculatedMenu.unitPrice),
                              );
                              setEditPriceManuallyTouched(false);
                            }}
                            className="text-[11px] font-bold text-[#c84b31] underline hover:text-[#a83b24]"
                          >
                            ใช้ราคาตามตัวเลือก (
                            {formatBaht(editingCalculatedMenu.unitPrice, symbol)})
                          </button>
                        )
                      ) : (
                        Math.abs(
                          (Number.parseFloat(editUnitPriceInput) || 0) -
                            editingItem.originalUnitPrice,
                        ) >= 0.005 && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditUnitPriceInput(
                                String(editingItem.originalUnitPrice),
                              );
                              setEditPriceManuallyTouched(false);
                            }}
                            className="text-[11px] font-bold text-[#c84b31] underline hover:text-[#a83b24]"
                          >
                            คืนราคาเดิม (
                            {formatBaht(editingItem.originalUnitPrice, symbol)})
                          </button>
                        )
                      )}
                    </div>

                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={editUnitPriceInput}
                      onChange={(e) => {
                        setEditUnitPriceInput(e.target.value);
                        setEditPriceManuallyTouched(true);
                      }}
                      className="mt-1.5 h-9 w-full rounded-xl border border-[#e8ded1] bg-white px-3 text-sm font-bold tabular-nums"
                    />

                    <div className="mt-2 flex flex-wrap gap-1">
                      {[-20, -10, -5, 5, 10, 20].map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => handleAdjustEditPriceDelta(delta)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold tabular-nums transition ${
                            delta < 0
                              ? "border-red-200 bg-white text-red-700 hover:bg-red-50"
                              : "border-emerald-200 bg-white text-[#2e6f40] hover:bg-emerald-50"
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1f1a17]">
                      หมายเหตุรายการ (ไม่บังคับ)
                    </label>
                    <input
                      type="text"
                      value={editSpecialNote}
                      onChange={(e) => setEditSpecialNote(e.target.value)}
                      placeholder="เช่น ไม่ได้เพิ่มไข่ดาว, เปลี่ยนเป็นหมูสับ"
                      className="mt-1 h-9 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {[
                        "ไม่ได้เพิ่มไข่ดาว",
                        "เปลี่ยนเนื้อสัตว์",
                        "เพิ่มพิเศษหน้าร้าน",
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleQuickEditNoteChip(preset)}
                          className="rounded-full border border-[#e8ded1] bg-[#faf7f2] px-2.5 py-0.5 text-[10px] font-semibold text-[#685d54] hover:border-[#c84b31] hover:text-[#c84b31]"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {editError && (
                  <p className="text-xs font-semibold text-red-600">
                    {editError}
                  </p>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDraftId(null);
                      setEditError(null);
                    }}
                    className="rounded-xl border border-[#e8ded1] bg-white px-3.5 py-2.5 text-xs font-bold text-[#685d54] hover:bg-[#f3ece1]"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveItemEdit}
                    className="flex-1 rounded-xl bg-[#2e6f40] py-2.5 text-xs font-bold text-white hover:bg-[#245932]"
                  >
                    บันทึกการแก้ไขรายการนี้
                  </button>
                </div>
              </div>
            ) : addTab === "menu" ? (
              configuringMenuItem ? (
                <div className="mt-4 flex-1 space-y-3 rounded-2xl border border-[#e8ded1] bg-white p-4">
                  <div className="flex items-start justify-between gap-2 border-b border-[#e8ded1] pb-2.5">
                    <div>
                      <p className="text-sm font-bold text-[#1f1a17]">
                        เลือกตัวเลือก: {configuringMenuItem.name}
                      </p>
                      <p className="text-xs text-[#c84b31] tabular-nums">
                        ราคาเริ่มต้น{" "}
                        {formatBaht(configuringMenuItem.basePrice, symbol)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfiguringMenuItem(null)}
                      className="rounded-lg border border-[#e8ded1] px-2.5 py-1 text-[11px] font-bold text-[#685d54] hover:bg-[#f3ece1]"
                    >
                      ย้อนกลับ
                    </button>
                  </div>

                  <div className="max-h-60 space-y-3 overflow-y-auto pr-1">
                    {configuringMenuItem.options.map((group) => {
                      const selectedIds = optionSelections[group.id] ?? [];
                      return (
                        <div key={group.id}>
                          <p className="text-xs font-bold text-[#1f1a17]">
                            {group.name}{" "}
                            {group.isRequired && (
                              <span className="text-[#c84b31]">*</span>
                            )}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {group.values.map((val) => {
                              const active = selectedIds.includes(val.id);
                              return (
                                <button
                                  key={val.id}
                                  type="button"
                                  onClick={() => toggleOptionChoice(group, val.id)}
                                  className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                                    active
                                      ? "border-[#c84b31] bg-[#c84b31] text-white"
                                      : "border-[#e8ded1] bg-[#faf7f2] text-[#1f1a17] hover:bg-[#f3ece1]"
                                  }`}
                                >
                                  {val.name}
                                  {val.priceDelta > 0
                                    ? ` +${formatBaht(val.priceDelta, symbol)}`
                                    : ""}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    <div>
                      <label className="block text-xs font-bold text-[#1f1a17]">
                        คำขอพิเศษ (ไม่บังคับ)
                      </label>
                      <input
                        type="text"
                        value={configSpecialNote}
                        onChange={(e) => setConfigSpecialNote(e.target.value)}
                        placeholder="เช่น ไม่ใส่ผัก"
                        className="mt-1 h-9 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
                      />
                    </div>
                  </div>

                  {configError && (
                    <p className="text-xs font-semibold text-red-600">
                      {configError}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleConfirmConfiguredItem}
                    className="w-full rounded-xl bg-[#2e6f40] py-2.5 text-xs font-bold text-white hover:bg-[#245932]"
                  >
                    {swapTargetDraftId
                      ? "เปลี่ยนเป็นรายการนี้"
                      : "+ เพิ่มรายการนี้ลงบิล"}
                  </button>
                </div>
              ) : (
                <div className="mt-3 flex flex-1 flex-col space-y-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#685d54]" />
                    <input
                      type="search"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="ค้นหาอาหาร / เครื่องดื่ม..."
                      className="h-9 w-full rounded-xl border border-[#e8ded1] bg-white pl-8 pr-3 text-xs"
                    />
                  </div>

                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCatId("all")}
                      className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                        selectedCatId === "all"
                          ? "bg-[#1f1a17] text-white"
                          : "border border-[#e8ded1] bg-white text-[#1f1a17]"
                      }`}
                    >
                      ทั้งหมด
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCatId(cat.id)}
                        className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                          selectedCatId === cat.id
                            ? "bg-[#1f1a17] text-white"
                            : "border border-[#e8ded1] bg-white text-[#1f1a17]"
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>

                  <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                    {filteredMenuItems.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[#685d54]">
                        ไม่พบเมนูที่ค้นหา
                      </p>
                    ) : (
                      filteredMenuItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectMenuItem(item)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#e8ded1] bg-white px-3 py-2 text-left transition hover:border-[#c84b31] hover:bg-[#faf7f2]"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#1f1a17]">
                              {item.name}
                            </p>
                            <p className="text-[10px] text-[#685d54]">
                              {item.categoryName || "เมนู"}
                              {item.options.length > 0
                                ? ` • เลือกตัวเลือกได้`
                                : ""}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-bold text-[#c84b31] tabular-nums">
                            {formatBaht(item.basePrice, symbol)} +
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )
            ) : (
              <form
                onSubmit={handleAddCustomItem}
                className="mt-4 space-y-3 rounded-2xl border border-[#e8ded1] bg-white p-4"
              >
                <div>
                  <label className="block text-xs font-bold text-[#1f1a17]">
                    ชื่อรายการพิเศษ *
                  </label>
                  <input
                    type="text"
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="เช่น น้ำแข็ง, น้ำเปล่าเพิ่ม, ท็อปปิ้งพิเศษ"
                    className="mt-1 h-9 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#1f1a17]">
                      ราคาต่อหน่วย (บาท) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step="1"
                      value={customPrice}
                      onChange={(e) => setCustomPrice(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#1f1a17]">
                      จำนวน
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={99}
                      value={customQty}
                      onChange={(e) => setCustomQty(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs font-bold tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1f1a17]">
                    หมายเหตุ (ไม่บังคับ)
                  </label>
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="รายละเอียดเพิ่มเติม"
                    className="mt-1 h-9 w-full rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#1f1a17] py-2.5 text-xs font-bold text-white hover:bg-[#332c28]"
                >
                  {swapTargetDraftId
                    ? "เปลี่ยนเป็นรายการพิเศษนี้"
                    : "+ เพิ่มรายการพิเศษลงบิล"}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[#e8ded1] bg-white px-5 py-3.5">
          {error && (
            <p className="mb-2.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-[#e8ded1] bg-white px-4 py-2.5 text-xs font-bold text-[#685d54] hover:bg-[#f3ece1]"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={saving || draftItems.length === 0}
              onClick={() => handleSubmit(false)}
              className="rounded-xl bg-[#2e6f40] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#245932] disabled:opacity-50"
            >
              {saving
                ? "กำลังบันทึก..."
                : mode === "complete"
                  ? "ยืนยันปิดออเดอร์"
                  : "บันทึกการแก้ไข"}
            </button>
            <button
              type="button"
              disabled={saving || draftItems.length === 0}
              onClick={() => handleSubmit(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f1a17] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#332c28] disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              {mode === "complete"
                ? "ปิดออเดอร์ & ปริ้นบิล"
                : "บันทึก & ปริ้นบิล"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
