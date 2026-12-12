import crypto from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import {
  categories,
  db,
  menuItems,
  menuOptions,
  menuOptionValues,
  type OptionType,
  type SelectionType,
} from "@/lib/db";
import { toDecimalString, toSatang } from "@/lib/pricing";
import { translateBatchThaiToEnglish } from "@/lib/translate";
import type { optionGroupInputSchema } from "@/lib/validators/admin";

export const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export type MenuOptionGroupInput = z.infer<typeof optionGroupInputSchema>;

export interface AdminOptionValueDTO {
  id: string;
  optionId: string;
  name: string;
  nameEn: string | null;
  priceDelta: number;
  isDefault: boolean;
  isAvailable: boolean;
  sortOrder: number;
}

export interface AdminOptionGroupDTO {
  id: string;
  menuItemId: string;
  name: string;
  nameEn: string | null;
  optionType: OptionType;
  selectionType: SelectionType;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  values: AdminOptionValueDTO[];
}

export interface AdminMenuItemDTO {
  id: string;
  restaurantId: string;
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
  createdAt: Date;
  updatedAt: Date;
  options: AdminOptionGroupDTO[];
}

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const adminItemOptionsSql = sql<AdminOptionGroupDTO[]>`COALESCE(
  (
    SELECT json_agg(
      json_build_object(
        'id', mo.id,
        'menuItemId', mo.menu_item_id,
        'name', mo.name,
        'nameEn', mo.name_en,
        'optionType', mo.option_type,
        'selectionType', mo.selection_type,
        'isRequired', mo.is_required,
        'minSelect', mo.min_select,
        'maxSelect', mo.max_select,
        'sortOrder', mo.sort_order,
        'values', COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', mov.id,
                'optionId', mov.option_id,
                'name', mov.name,
                'nameEn', mov.name_en,
                'priceDelta', mov.price_delta::double precision,
                'isDefault', mov.is_default,
                'isAvailable', mov.is_available,
                'sortOrder', mov.sort_order
              )
              ORDER BY mov.sort_order ASC, mov.created_at ASC
            )
            FROM menu_option_values mov
            WHERE mov.option_id = mo.id
          ),
          '[]'::json
        )
      )
      ORDER BY mo.sort_order ASC, mo.created_at ASC
    )
    FROM menu_options mo
    WHERE mo.menu_item_id = ${menuItems.id}
  ),
  '[]'::json
)`;

function mapAdminMenuItemRow(row: {
  id: string;
  restaurantId: string;
  categoryId: string;
  categoryName: string | null;
  name: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  basePrice: string;
  isAvailable: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  options: AdminOptionGroupDTO[] | string | null;
}): AdminMenuItemDTO {
  const options =
    typeof row.options === "string"
      ? (JSON.parse(row.options) as AdminOptionGroupDTO[])
      : (row.options ?? []);

  return {
    id: row.id,
    restaurantId: row.restaurantId,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    name: row.name,
    nameEn: row.nameEn,
    description: row.description,
    descriptionEn: row.descriptionEn,
    imageUrl: row.imageUrl,
    basePrice: Number.parseFloat(row.basePrice),
    isAvailable: row.isAvailable,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    options,
  };
}

export async function loadAdminMenuItems(
  restaurantId: string,
): Promise<AdminMenuItemDTO[]> {
  const rows = await db
    .select({
      id: menuItems.id,
      restaurantId: menuItems.restaurantId,
      categoryId: menuItems.categoryId,
      categoryName: categories.name,
      name: menuItems.name,
      nameEn: menuItems.nameEn,
      description: menuItems.description,
      descriptionEn: menuItems.descriptionEn,
      imageUrl: menuItems.imageUrl,
      basePrice: menuItems.basePrice,
      isAvailable: menuItems.isAvailable,
      sortOrder: menuItems.sortOrder,
      createdAt: menuItems.createdAt,
      updatedAt: menuItems.updatedAt,
      options: adminItemOptionsSql,
    })
    .from(menuItems)
    .leftJoin(categories, eq(categories.id, menuItems.categoryId))
    .where(eq(menuItems.restaurantId, restaurantId))
    .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt));

  return rows.map(mapAdminMenuItemRow);
}

export async function loadAdminMenuItemById(
  restaurantId: string,
  itemId: string,
): Promise<AdminMenuItemDTO | null> {
  const [row] = await db
    .select({
      id: menuItems.id,
      restaurantId: menuItems.restaurantId,
      categoryId: menuItems.categoryId,
      categoryName: categories.name,
      name: menuItems.name,
      nameEn: menuItems.nameEn,
      description: menuItems.description,
      descriptionEn: menuItems.descriptionEn,
      imageUrl: menuItems.imageUrl,
      basePrice: menuItems.basePrice,
      isAvailable: menuItems.isAvailable,
      sortOrder: menuItems.sortOrder,
      createdAt: menuItems.createdAt,
      updatedAt: menuItems.updatedAt,
      options: adminItemOptionsSql,
    })
    .from(menuItems)
    .leftJoin(categories, eq(categories.id, menuItems.categoryId))
    .where(
      and(
        eq(menuItems.id, itemId),
        eq(menuItems.restaurantId, restaurantId),
      ),
    )
    .limit(1);

  return row ? mapAdminMenuItemRow(row) : null;
}

export async function insertMenuOptionsBatch(
  tx: DbTransaction,
  restaurantId: string,
  menuItemId: string,
  options: MenuOptionGroupInput[],
): Promise<void> {
  if (options.length === 0) return;

  const baseTime = Date.now();
  let valSeq = 0;

  const optionRows: Array<typeof menuOptions.$inferInsert> = [];
  const valueRows: Array<typeof menuOptionValues.$inferInsert> = [];

  for (let optIdx = 0; optIdx < options.length; optIdx++) {
    const opt = options[optIdx];
    const maxSelect =
      opt.selectionType === "single" ? 1 : Math.max(1, opt.maxSelect);
    const minSelect = opt.isRequired
      ? Math.max(1, Math.min(opt.minSelect, maxSelect))
      : Math.min(opt.minSelect, maxSelect);

    const optionId = crypto.randomUUID();
    const optCreatedAt = new Date(baseTime + optIdx);

    optionRows.push({
      id: optionId,
      restaurantId,
      menuItemId,
      name: opt.name,
      nameEn: opt.nameEn?.trim() || null,
      optionType: opt.optionType,
      selectionType: opt.selectionType,
      isRequired: opt.isRequired,
      minSelect,
      maxSelect,
      sortOrder: opt.sortOrder ?? optIdx,
      createdAt: optCreatedAt,
      updatedAt: optCreatedAt,
    });

    for (let valIdx = 0; valIdx < opt.values.length; valIdx++) {
      const val = opt.values[valIdx];
      const valCreatedAt = new Date(baseTime + valSeq++);
      valueRows.push({
        id: crypto.randomUUID(),
        optionId,
        name: val.name,
        nameEn: val.nameEn?.trim() || null,
        priceDelta: toDecimalString(toSatang(val.priceDelta)),
        isDefault: val.isDefault,
        isAvailable: val.isAvailable,
        sortOrder: val.sortOrder ?? valIdx,
        createdAt: valCreatedAt,
        updatedAt: valCreatedAt,
      });
    }
  }

  await tx.insert(menuOptions).values(optionRows);

  if (valueRows.length > 0) {
    await tx.insert(menuOptionValues).values(valueRows);
  }
}

export async function autoFillMenuOptionsEnglish(
  options: MenuOptionGroupInput[],
): Promise<MenuOptionGroupInput[]> {
  if (options.length === 0) return options;

  const textsToTranslate: string[] = [];
  const groupSlotMap = new Map<number, number>();
  const valueSlotMap = new Map<string, number>();

  options.forEach((group, groupIndex) => {
    if (!group.nameEn?.trim() && group.name.trim()) {
      groupSlotMap.set(groupIndex, textsToTranslate.length);
      textsToTranslate.push(group.name.trim());
    }
    group.values.forEach((val, valueIndex) => {
      if (!val.nameEn?.trim() && val.name.trim()) {
        valueSlotMap.set(`${groupIndex}:${valueIndex}`, textsToTranslate.length);
        textsToTranslate.push(val.name.trim());
      }
    });
  });

  if (textsToTranslate.length === 0) return options;

  try {
    const { translations } = await translateBatchThaiToEnglish(textsToTranslate);
    return options.map((group, groupIndex) => {
      const groupSlot = groupSlotMap.get(groupIndex);
      const nextGroupNameEn =
        groupSlot !== undefined
          ? translations[groupSlot] || group.nameEn?.trim() || null
          : group.nameEn?.trim() || null;

      return {
        ...group,
        nameEn: nextGroupNameEn,
        values: group.values.map((val, valueIndex) => {
          const valSlot = valueSlotMap.get(`${groupIndex}:${valueIndex}`);
          const nextValueNameEn =
            valSlot !== undefined
              ? translations[valSlot] || val.nameEn?.trim() || null
              : val.nameEn?.trim() || null;
          return {
            ...val,
            nameEn: nextValueNameEn,
          };
        }),
      };
    });
  } catch {
    return options;
  }
}

export async function autoFillMenuItemCreateEnglish<
  T extends {
    name: string;
    nameEn?: string | null;
    description?: string | null;
    descriptionEn?: string | null;
    options?: MenuOptionGroupInput[];
  },
>(data: T): Promise<T> {
  const texts: string[] = [];
  let nameSlot = -1;
  let descSlot = -1;
  const groupSlotMap = new Map<number, number>();
  const valueSlotMap = new Map<string, number>();

  if (!data.nameEn?.trim() && data.name.trim()) {
    nameSlot = texts.length;
    texts.push(data.name.trim());
  }

  if (!data.descriptionEn?.trim() && data.description?.trim()) {
    descSlot = texts.length;
    texts.push(data.description.trim());
  }

  const options = data.options ?? [];
  options.forEach((group, groupIndex) => {
    if (!group.nameEn?.trim() && group.name.trim()) {
      groupSlotMap.set(groupIndex, texts.length);
      texts.push(group.name.trim());
    }
    group.values.forEach((val, valueIndex) => {
      if (!val.nameEn?.trim() && val.name.trim()) {
        valueSlotMap.set(`${groupIndex}:${valueIndex}`, texts.length);
        texts.push(val.name.trim());
      }
    });
  });

  if (texts.length === 0) return data;

  try {
    const { translations } = await translateBatchThaiToEnglish(texts);
    return {
      ...data,
      nameEn:
        nameSlot >= 0
          ? translations[nameSlot] || data.nameEn?.trim() || null
          : data.nameEn?.trim() || null,
      descriptionEn:
        descSlot >= 0
          ? translations[descSlot] || data.descriptionEn?.trim() || null
          : data.descriptionEn?.trim() || null,
      options: data.options
        ? options.map((group, groupIndex) => {
            const gSlot = groupSlotMap.get(groupIndex);
            return {
              ...group,
              nameEn:
                gSlot !== undefined
                  ? translations[gSlot] || group.nameEn?.trim() || null
                  : group.nameEn?.trim() || null,
              values: group.values.map((val, valueIndex) => {
                const vSlot = valueSlotMap.get(`${groupIndex}:${valueIndex}`);
                return {
                  ...val,
                  nameEn:
                    vSlot !== undefined
                      ? translations[vSlot] || val.nameEn?.trim() || null
                      : val.nameEn?.trim() || null,
                };
              }),
            };
          })
        : undefined,
    };
  } catch {
    return data;
  }
}

export async function autoFillMenuItemPatchEnglish(
  data: {
    name?: string;
    nameEn?: string | null;
    description?: string | null;
    descriptionEn?: string | null;
    options?: MenuOptionGroupInput[];
  },
  existing: {
    name: string;
    nameEn: string | null;
    description: string | null;
    descriptionEn: string | null;
  },
): Promise<{
  nameEn?: string | null;
  descriptionEn?: string | null;
  options?: MenuOptionGroupInput[];
}> {
  const texts: string[] = [];
  let nameSlot = -1;
  let descSlot = -1;
  const groupSlotMap = new Map<number, number>();
  const valueSlotMap = new Map<string, number>();

  const shouldTranslateName =
    data.name !== undefined &&
    Boolean(data.name.trim()) &&
    (data.nameEn === null ||
      data.nameEn === "" ||
      (data.nameEn === undefined && !existing.nameEn?.trim()));

  if (shouldTranslateName && data.name) {
    nameSlot = texts.length;
    texts.push(data.name.trim());
  }

  const shouldTranslateDesc =
    data.description !== undefined &&
    Boolean(data.description?.trim()) &&
    (data.descriptionEn === null ||
      data.descriptionEn === "" ||
      (data.descriptionEn === undefined && !existing.descriptionEn?.trim()));

  if (shouldTranslateDesc && data.description) {
    descSlot = texts.length;
    texts.push(data.description.trim());
  }

  const options = data.options;
  if (options) {
    options.forEach((group, groupIndex) => {
      if (!group.nameEn?.trim() && group.name.trim()) {
        groupSlotMap.set(groupIndex, texts.length);
        texts.push(group.name.trim());
      }
      group.values.forEach((val, valueIndex) => {
        if (!val.nameEn?.trim() && val.name.trim()) {
          valueSlotMap.set(`${groupIndex}:${valueIndex}`, texts.length);
          texts.push(val.name.trim());
        }
      });
    });
  }

  let translations: Array<string | null> = [];
  if (texts.length > 0) {
    try {
      const res = await translateBatchThaiToEnglish(texts);
      translations = res.translations;
    } catch {
      translations = [];
    }
  }

  const resolvedNameEn =
    nameSlot >= 0
      ? translations[nameSlot] || data.nameEn?.trim() || null
      : data.nameEn !== undefined
        ? data.nameEn?.trim() || null
        : undefined;

  const resolvedDescriptionEn =
    descSlot >= 0
      ? translations[descSlot] || data.descriptionEn?.trim() || null
      : data.descriptionEn !== undefined
        ? data.descriptionEn?.trim() || null
        : undefined;

  const resolvedOptions = options
    ? options.map((group, groupIndex) => {
        const gSlot = groupSlotMap.get(groupIndex);
        return {
          ...group,
          nameEn:
            gSlot !== undefined
              ? translations[gSlot] || group.nameEn?.trim() || null
              : group.nameEn?.trim() || null,
          values: group.values.map((val, valueIndex) => {
            const vSlot = valueSlotMap.get(`${groupIndex}:${valueIndex}`);
            return {
              ...val,
              nameEn:
                vSlot !== undefined
                  ? translations[vSlot] || val.nameEn?.trim() || null
                  : val.nameEn?.trim() || null,
            };
          }),
        };
      })
    : undefined;

  return {
    nameEn: resolvedNameEn,
    descriptionEn: resolvedDescriptionEn,
    options: resolvedOptions,
  };
}
