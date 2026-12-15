"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { OptionType, SelectionType } from "../../../db/schema";

export interface EditableOptionValue {
  name: string;
  nameEn?: string | null;
  priceDelta: number;
  isDefault: boolean;
  isAvailable: boolean;
  sortOrder: number;
}

export interface EditableOptionGroup {
  name: string;
  nameEn?: string | null;
  optionType: OptionType;
  selectionType: SelectionType;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  values: EditableOptionValue[];
}

function normalizeGroupOrders(
  list: EditableOptionGroup[],
): EditableOptionGroup[] {
  return list.map((grp, idx) => ({ ...grp, sortOrder: idx + 1 }));
}

export function OptionGroupEditor({
  options,
  onChange,
}: {
  options: EditableOptionGroup[];
  onChange: (next: EditableOptionGroup[]) => void;
}) {
  const addPreset = (preset: "size" | "protein" | "spice" | "addon") => {
    if (preset === "size") {
      onChange(
        normalizeGroupOrders([
          {
            name: "ขนาดอาหาร",
            nameEn: "Size",
            optionType: "size",
            selectionType: "single",
            isRequired: true,
            minSelect: 1,
            maxSelect: 1,
            sortOrder: 1,
            values: [
              {
                name: "ธรรมดา",
                nameEn: "Regular",
                priceDelta: 0,
                isDefault: true,
                isAvailable: true,
                sortOrder: 1,
              },
              {
                name: "พิเศษ",
                nameEn: "Special",
                priceDelta: 10,
                isDefault: false,
                isAvailable: true,
                sortOrder: 2,
              },
            ],
          },
          ...options,
        ]),
      );
      return;
    }

    const sortOrder = options.length + 1;
    if (preset === "protein") {
      onChange(
        normalizeGroupOrders([
          ...options,
          {
            name: "เลือกเนื้อสัตว์",
            nameEn: "Choose Protein",
            optionType: "protein",
            selectionType: "single",
            isRequired: true,
            minSelect: 1,
            maxSelect: 1,
            sortOrder,
            values: [
              {
                name: "หมูสับ",
                nameEn: "Minced Pork",
                priceDelta: 0,
                isDefault: true,
                isAvailable: true,
                sortOrder: 1,
              },
              {
                name: "ไก่",
                nameEn: "Chicken",
                priceDelta: 0,
                isDefault: false,
                isAvailable: true,
                sortOrder: 2,
              },
              {
                name: "เนื้อตุ๋น",
                nameEn: "Braised Beef",
                priceDelta: 25,
                isDefault: false,
                isAvailable: true,
                sortOrder: 3,
              },
            ],
          },
        ]),
      );
      return;
    }

    if (preset === "spice") {
      onChange(
        normalizeGroupOrders([
          ...options,
          {
            name: "ระดับความเผ็ด",
            nameEn: "Spice Level",
            optionType: "spice",
            selectionType: "single",
            isRequired: true,
            minSelect: 1,
            maxSelect: 1,
            sortOrder,
            values: [
              {
                name: "ไม่เผ็ด",
                nameEn: "Not Spicy",
                priceDelta: 0,
                isDefault: false,
                isAvailable: true,
                sortOrder: 1,
              },
              {
                name: "เผ็ดน้อย",
                nameEn: "Mild",
                priceDelta: 0,
                isDefault: false,
                isAvailable: true,
                sortOrder: 2,
              },
              {
                name: "เผ็ดกลาง",
                nameEn: "Medium Spicy",
                priceDelta: 0,
                isDefault: true,
                isAvailable: true,
                sortOrder: 3,
              },
              {
                name: "เผ็ดมาก",
                nameEn: "Very Spicy",
                priceDelta: 0,
                isDefault: false,
                isAvailable: true,
                sortOrder: 4,
              },
            ],
          },
        ]),
      );
      return;
    }

    onChange(
      normalizeGroupOrders([
        ...options,
        {
          name: "เครื่องเคียง / เพิ่มเติม",
          nameEn: "Side Dishes / Add-ons",
          optionType: "addon",
          selectionType: "multiple",
          isRequired: false,
          minSelect: 0,
          maxSelect: 5,
          sortOrder,
          values: [
            {
              name: "เพิ่มเส้นขนมจีน",
              nameEn: "Extra Rice Noodles",
              priceDelta: 15,
              isDefault: false,
              isAvailable: true,
              sortOrder: 1,
            },
            {
              name: "ไข่ต้มยางมะตูม",
              nameEn: "Soft-Boiled Egg",
              priceDelta: 15,
              isDefault: false,
              isAvailable: true,
              sortOrder: 2,
            },
            {
              name: "แคบหมูกรอบ",
              nameEn: "Crispy Pork Rinds",
              priceDelta: 20,
              isDefault: false,
              isAvailable: true,
              sortOrder: 3,
            },
          ],
        },
      ]),
    );
  };

  const updateGroup = (
    idx: number,
    patch: Partial<EditableOptionGroup>,
  ) => {
    onChange(
      options.map((grp, i) => {
        if (i !== idx) return grp;
        const next = { ...grp, ...patch };
        if (next.selectionType === "single") {
          next.maxSelect = 1;
          next.minSelect = next.isRequired ? 1 : 0;
        }
        return next;
      }),
    );
  };

  const moveGroup = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange(normalizeGroupOrders(next));
  };

  const removeGroup = (idx: number) => {
    onChange(normalizeGroupOrders(options.filter((_, i) => i !== idx)));
  };

  const addValue = (groupIdx: number) => {
    const grp = options[groupIdx];
    const nextValues: EditableOptionValue[] = [
      ...grp.values,
      {
        name: "",
        nameEn: "",
        priceDelta: 0,
        isDefault: false,
        isAvailable: true,
        sortOrder: grp.values.length + 1,
      },
    ];
    updateGroup(groupIdx, { values: nextValues });
  };

  const updateValue = (
    groupIdx: number,
    valIdx: number,
    patch: Partial<EditableOptionValue>,
  ) => {
    const grp = options[groupIdx];
    const nextValues = grp.values.map((val, i) => {
      if (i !== valIdx) {
        if (patch.isDefault && grp.selectionType === "single") {
          return { ...val, isDefault: false };
        }
        return val;
      }
      return { ...val, ...patch };
    });
    updateGroup(groupIdx, { values: nextValues });
  };

  const removeValue = (groupIdx: number, valIdx: number) => {
    const grp = options[groupIdx];
    if (grp.values.length <= 1) return;
    updateGroup(groupIdx, {
      values: grp.values.filter((_, i) => i !== valIdx),
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-bold text-[#1f1a17]">
          ตัวเลือกปรับแต่งอาหาร (ขนาด / เนื้อสัตว์ / ความเผ็ด / เพิ่มเติม)
        </label>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => addPreset("size")}
            className="rounded-lg border border-[#c84b31]/35 bg-[#c84b31]/5 px-2.5 py-1 text-[11px] font-bold text-[#c84b31] hover:bg-[#c84b31]/10"
          >
            + กลุ่มขนาด (ธรรมดา/พิเศษ)
          </button>
          <button
            type="button"
            onClick={() => addPreset("protein")}
            className="rounded-lg border border-[#e8ded1] bg-[#faf7f2] px-2.5 py-1 text-[11px] font-semibold text-[#1f1a17] hover:bg-[#f3ece1]"
          >
            + กลุ่มเนื้อสัตว์
          </button>
          <button
            type="button"
            onClick={() => addPreset("spice")}
            className="rounded-lg border border-[#e8ded1] bg-[#faf7f2] px-2.5 py-1 text-[11px] font-semibold text-[#1f1a17] hover:bg-[#f3ece1]"
          >
            + กลุ่มความเผ็ด
          </button>
          <button
            type="button"
            onClick={() => addPreset("addon")}
            className="rounded-lg border border-[#e8ded1] bg-[#faf7f2] px-2.5 py-1 text-[11px] font-semibold text-[#1f1a17] hover:bg-[#f3ece1]"
          >
            + กลุ่มเครื่องเพิ่ม
          </button>
        </div>
      </div>

      {options.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#e8ded1] p-4 text-center text-xs text-[#685d54]">
          เมนูนี้ยังไม่มีตัวเลือกเพิ่มเติม (สามารถกดปุ่มด้านบนเพื่อเพิ่มได้)
        </p>
      ) : (
        <div className="space-y-3">
          {options.map((grp, gIdx) => (
            <div
              key={gIdx}
              className="rounded-xl border border-[#e8ded1] bg-[#faf7f2]/60 p-3.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  required
                  value={grp.name}
                  onChange={(e) => updateGroup(gIdx, { name: e.target.value })}
                  placeholder="ชื่อกลุ่มตัวเลือก (ไทย)"
                  className="h-9 min-w-[140px] flex-1 rounded-lg border border-[#e8ded1] bg-white px-3 text-xs font-bold"
                />
                <input
                  type="text"
                  value={grp.nameEn ?? ""}
                  onChange={(e) => updateGroup(gIdx, { nameEn: e.target.value })}
                  placeholder="Option Group (EN)"
                  className="h-9 min-w-[140px] flex-1 rounded-lg border border-[#e8ded1] bg-white px-3 text-xs"
                />

                <select
                  value={grp.optionType}
                  onChange={(e) =>
                    updateGroup(gIdx, {
                      optionType: e.target.value as OptionType,
                    })
                  }
                  className="h-9 rounded-lg border border-[#e8ded1] bg-white px-2 text-xs"
                >
                  <option value="size">ขนาดอาหาร</option>
                  <option value="protein">เนื้อสัตว์</option>
                  <option value="spice">ความเผ็ด</option>
                  <option value="addon">เพิ่มเครื่อง/ท็อปปิ้ง</option>
                  <option value="custom">ทั่วไป</option>
                </select>

                <select
                  value={grp.selectionType}
                  onChange={(e) =>
                    updateGroup(gIdx, {
                      selectionType: e.target.value as SelectionType,
                    })
                  }
                  className="h-9 rounded-lg border border-[#e8ded1] bg-white px-2 text-xs"
                >
                  <option value="single">เลือก 1 อย่าง</option>
                  <option value="multiple">เลือกได้หลายอย่าง</option>
                </select>

                <label className="inline-flex items-center gap-1 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={grp.isRequired}
                    onChange={(e) =>
                      updateGroup(gIdx, { isRequired: e.target.checked })
                    }
                  />
                  บังคับเลือก
                </label>

                {grp.selectionType === "multiple" && (
                  <label className="inline-flex items-center gap-1 text-xs">
                    สูงสุด
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={grp.maxSelect}
                      onChange={(e) =>
                        updateGroup(gIdx, {
                          maxSelect: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="h-8 w-14 rounded-lg border border-[#e8ded1] bg-white px-2 text-center text-xs"
                    />
                  </label>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={gIdx === 0}
                    onClick={() => moveGroup(gIdx, -1)}
                    className="rounded-lg border border-[#e8ded1] bg-white p-1.5 text-[#1f1a17] hover:bg-[#f3ece1] disabled:opacity-35"
                    aria-label={`เลื่อนกลุ่ม ${grp.name || gIdx + 1} ขึ้น`}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={gIdx === options.length - 1}
                    onClick={() => moveGroup(gIdx, 1)}
                    className="rounded-lg border border-[#e8ded1] bg-white p-1.5 text-[#1f1a17] hover:bg-[#f3ece1] disabled:opacity-35"
                    aria-label={`เลื่อนกลุ่ม ${grp.name || gIdx + 1} ลง`}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeGroup(gIdx)}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                    aria-label="ลบกลุ่มตัวเลือก"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 space-y-1.5">
                {grp.values.map((val, vIdx) => (
                  <div key={vIdx} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      required
                      value={val.name}
                      onChange={(e) =>
                        updateValue(gIdx, vIdx, { name: e.target.value })
                      }
                      placeholder="ชื่อตัวเลือกย่อย (ไทย)"
                      className="h-8 min-w-[130px] flex-1 rounded-lg border border-[#e8ded1] bg-white px-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={val.nameEn ?? ""}
                      onChange={(e) =>
                        updateValue(gIdx, vIdx, { nameEn: e.target.value })
                      }
                      placeholder="Option value (EN)"
                      className="h-8 min-w-[130px] flex-1 rounded-lg border border-[#e8ded1] bg-white px-2.5 text-xs"
                    />
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-[#685d54]">+฿</span>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={val.priceDelta}
                        onChange={(e) =>
                          updateValue(gIdx, vIdx, {
                            priceDelta: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="h-8 w-20 rounded-lg border border-[#e8ded1] bg-white px-2 text-xs tabular-nums"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1 text-[11px] text-[#685d54]">
                      <input
                        type="checkbox"
                        checked={val.isDefault}
                        onChange={(e) =>
                          updateValue(gIdx, vIdx, {
                            isDefault: e.target.checked,
                          })
                        }
                      />
                      ค่าเริ่มต้น
                    </label>
                    <button
                      type="button"
                      disabled={grp.values.length <= 1}
                      onClick={() => removeValue(gIdx, vIdx)}
                      className="rounded p-1 text-[#685d54] hover:text-red-600 disabled:opacity-30"
                      aria-label="ลบตัวเลือกย่อย"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => addValue(gIdx)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#c84b31] hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  เพิ่มตัวเลือกย่อย
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
