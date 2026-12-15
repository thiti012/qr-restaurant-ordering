import { z } from "zod";
import { ORDER_STATUSES } from "../../../db/schema";

export const createOrderItemSchema = z.object({
  menuItemId: z.string().uuid("รหัสเมนูไม่ถูกต้อง"),
  quantity: z
    .number()
    .int("จำนวนต้องเป็นจำนวนเต็ม")
    .min(1, "จำนวนต้องอย่างน้อย 1")
    .max(50, "สั่งได้สูงสุด 50 รายการต่อแถว"),
  optionValueIds: z
    .array(z.string().uuid("รหัสตัวเลือกไม่ถูกต้อง"))
    .max(30)
    .default([]),
  specialInstructions: z
    .string()
    .trim()
    .max(300, "คำขอพิเศษต้องไม่เกิน 300 ตัวอักษร")
    .nullable()
    .optional(),
});

export const createOrderSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "idempotencyKey ไม่ถูกต้อง")
    .max(128, "idempotencyKey ยาวเกินไป"),
  tableNumber: z
    .string()
    .trim()
    .max(20, "หมายเลขโต๊ะยาวเกินไป")
    .nullable()
    .optional(),
  customerName: z
    .string()
    .trim()
    .max(80, "ชื่อผู้สั่งยาวเกินไป")
    .nullable()
    .optional(),
  customerNote: z
    .string()
    .trim()
    .max(300, "หมายเหตุยาวเกินไป")
    .nullable()
    .optional(),
  items: z
    .array(createOrderItemSchema)
    .min(1, "กรุณาเลือกอาหารอย่างน้อย 1 รายการ")
    .max(50, "สั่งอาหารได้สูงสุด 50 รายการต่อออเดอร์"),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const batchOrdersSchema = z.object({
  orders: z
    .array(
      z.object({
        orderId: z.string().uuid(),
        token: z.string().min(10).max(128),
      }),
    )
    .max(25),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

const billItemBaseFields = {
  quantity: z
    .number()
    .int("จำนวนต้องเป็นจำนวนเต็ม")
    .min(1, "จำนวนต้องอย่างน้อย 1")
    .max(99, "จำนวนสูงสุด 99 ต่อรายการ"),
  isComped: z.boolean().default(false),
  compReason: z
    .string()
    .trim()
    .max(160, "เหตุผลต้องไม่เกิน 160 ตัวอักษร")
    .nullable()
    .optional(),
  specialInstructions: z
    .string()
    .trim()
    .max(300, "คำขอพิเศษต้องไม่เกิน 300 ตัวอักษร")
    .nullable()
    .optional(),
};

const optionalUnitPriceOverride = z
  .number()
  .finite("ราคาไม่ถูกต้อง")
  .min(0, "ราคาต้องไม่ติดลบ")
  .max(100000, "ราคาสูงเกินไป")
  .nullable()
  .optional();

export const adminBillExistingItemSchema = z.object({
  kind: z.literal("existing"),
  orderItemId: z.string().uuid("รหัสรายการเดิมไม่ถูกต้อง"),
  unitPriceOverride: optionalUnitPriceOverride,
  ...billItemBaseFields,
});

export const adminBillMenuItemSchema = z.object({
  kind: z.literal("menu"),
  menuItemId: z.string().uuid("รหัสเมนูไม่ถูกต้อง"),
  optionValueIds: z
    .array(z.string().uuid("รหัสตัวเลือกไม่ถูกต้อง"))
    .max(30)
    .default([]),
  unitPriceOverride: optionalUnitPriceOverride,
  ...billItemBaseFields,
});

export const adminBillCustomItemSchema = z.object({
  kind: z.literal("custom"),
  name: z
    .string()
    .trim()
    .min(1, "กรุณาระบุชื่อรายการ")
    .max(120, "ชื่อรายการยาวเกินไป"),
  nameEn: z
    .string()
    .trim()
    .max(120, "ชื่อภาษาอังกฤษยาวเกินไป")
    .nullable()
    .optional(),
  unitPrice: z
    .number()
    .finite("ราคาไม่ถูกต้อง")
    .min(0, "ราคาต้องไม่ติดลบ")
    .max(100000, "ราคาสูงเกินไป"),
  ...billItemBaseFields,
});

export const adminBillItemSchema = z.discriminatedUnion("kind", [
  adminBillExistingItemSchema,
  adminBillMenuItemSchema,
  adminBillCustomItemSchema,
]);

export const updateOrderBillSchema = z.object({
  items: z
    .array(adminBillItemSchema)
    .min(1, "บิลต้องมีอย่างน้อย 1 รายการ")
    .max(80, "รายการในบิลมากเกินไป"),
  discountAmount: z
    .number()
    .finite("ส่วนลดไม่ถูกต้อง")
    .min(0, "ส่วนลดต้องไม่ติดลบ")
    .max(100000, "ส่วนลดสูงเกินไป")
    .default(0),
  adjustmentNote: z
    .string()
    .trim()
    .max(300, "หมายเหตุแก้ไขบิลยาวเกินไป")
    .nullable()
    .optional(),
  completeOrder: z.boolean().default(true),
});

export type AdminBillItemInput = z.infer<typeof adminBillItemSchema>;
export type UpdateOrderBillInput = z.infer<typeof updateOrderBillSchema>;
