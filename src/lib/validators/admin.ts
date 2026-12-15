import { z } from "zod";
import { OPTION_TYPES, SELECTION_TYPES } from "../../../db/schema";

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "กรุณาระบุชื่อหมวดหมู่").max(80),
  nameEn: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  descriptionEn: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().default(true),
});

export const categoryReorderSchema = z.object({
  orderedIds: z
    .array(z.string().uuid("รหัสหมวดหมู่ไม่ถูกต้อง"))
    .min(1, "กรุณาระบุลำดับหมวดหมู่")
    .max(200, "จำนวนหมวดหมู่มากเกินไป"),
});

export const categoryPatchSchema = z.object({
  name: z.string().trim().min(1, "กรุณาระบุชื่อหมวดหมู่").max(80).optional(),
  nameEn: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  descriptionEn: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});

export const optionValueInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "กรุณาระบุชื่อตัวเลือกย่อย").max(80),
  nameEn: z.string().trim().max(80).nullable().optional(),
  priceDelta: z.number().min(0, "ราคาเพิ่มเติมต้องไม่ติดลบ").max(99999).default(0),
  isDefault: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
});

export const optionGroupInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "กรุณาระบุชื่อกลุ่มตัวเลือก").max(80),
  nameEn: z.string().trim().max(80).nullable().optional(),
  optionType: z.enum(OPTION_TYPES).default("custom"),
  selectionType: z.enum(SELECTION_TYPES).default("single"),
  isRequired: z.boolean().default(false),
  minSelect: z.number().int().min(0).max(50).default(0),
  maxSelect: z.number().int().min(1).max(50).default(1),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  values: z
    .array(optionValueInputSchema)
    .min(1, "แต่ละกลุ่มตัวเลือกต้องมีอย่างน้อย 1 รายการ"),
});

export const menuItemCreateSchema = z.object({
  categoryId: z.string().uuid("กรุณาเลือกหมวดหมู่"),
  name: z.string().trim().min(1, "กรุณาระบุชื่ออาหาร").max(120),
  nameEn: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  descriptionEn: z.string().trim().max(500).nullable().optional(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  basePrice: z.number().min(0, "ราคาต้องไม่ติดลบ").max(999999),
  isAvailable: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  options: z.array(optionGroupInputSchema).max(20).default([]),
});

export const menuItemPatchSchema = z.object({
  categoryId: z.string().uuid("กรุณาเลือกหมวดหมู่").optional(),
  name: z.string().trim().min(1, "กรุณาระบุชื่ออาหาร").max(120).optional(),
  nameEn: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  descriptionEn: z.string().trim().max(500).nullable().optional(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  basePrice: z.number().min(0, "ราคาต้องไม่ติดลบ").max(999999).optional(),
  isAvailable: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  options: z.array(optionGroupInputSchema).max(20).optional(),
});

export const settingsUpdateSchema = z.object({
  name: z.string().trim().min(1, "กรุณาระบุชื่อร้าน").max(120),
  nameEn: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  descriptionEn: z.string().trim().max(500).nullable().optional(),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  addressEn: z.string().trim().max(300).nullable().optional(),
  lineEnabled: z.boolean().default(false),
  lineTargetId: z.string().trim().max(120).nullable().optional(),
  lineChannelAccessToken: z.string().trim().max(500).nullable().optional(),
  clearLineToken: z.boolean().optional(),
  ttsEnabledDefault: z.boolean().default(true),
  currencySymbol: z.string().trim().min(1).max(5).default("฿"),
  qrBaseUrl: z.string().trim().max(300).nullable().optional(),
  defaultTablesCount: z.number().int().min(1).max(200).default(10),
});
