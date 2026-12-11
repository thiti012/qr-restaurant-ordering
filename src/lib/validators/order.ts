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
