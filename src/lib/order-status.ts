import type { LineNotifyStatus } from "../../db/schema";
import type { CustomerLocale } from "./i18n";

export const ORDER_STATUSES = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "completed",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  {
    labelTh: string;
    labelEn: string;
    descriptionTh: string;
    descriptionEn: string;
    badgeClass: string;
    nextStatuses: OrderStatus[];
  }
> = {
  pending: {
    labelTh: "รอรับออเดอร์",
    labelEn: "Pending",
    descriptionTh: "ส่งออเดอร์เข้าครัวแล้ว กำลังรอร้านยืนยัน",
    descriptionEn: "Your order has been sent to the kitchen and is awaiting confirmation.",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    nextStatuses: ["accepted", "cancelled"],
  },
  accepted: {
    labelTh: "รับออเดอร์แล้ว",
    labelEn: "Accepted",
    descriptionTh: "ทางร้านรับออเดอร์เรียบร้อยแล้ว",
    descriptionEn: "The restaurant has accepted your order.",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    nextStatuses: ["preparing", "cancelled"],
  },
  preparing: {
    labelTh: "กำลังปรุงอาหาร",
    labelEn: "Preparing",
    descriptionTh: "ครัวกำลังปรุงอาหารให้คุณ",
    descriptionEn: "The kitchen is preparing your food.",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-200",
    nextStatuses: ["ready", "cancelled"],
  },
  ready: {
    labelTh: "พร้อมเสิร์ฟ",
    labelEn: "Ready",
    descriptionTh: "อาหารทำเสร็จแล้ว พร้อมเสิร์ฟหรือรับอาหาร",
    descriptionEn: "Your food is ready to be served or picked up.",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    nextStatuses: ["completed", "cancelled"],
  },
  completed: {
    labelTh: "เสร็จสิ้น",
    labelEn: "Completed",
    descriptionTh: "เสิร์ฟและเสร็จสิ้นรายการเรียบร้อย",
    descriptionEn: "Your order has been served and completed.",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
    nextStatuses: [],
  },
  cancelled: {
    labelTh: "ยกเลิก",
    labelEn: "Cancelled",
    descriptionTh: "ออเดอร์นี้ถูกยกเลิกแล้ว",
    descriptionEn: "This order has been cancelled.",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
    nextStatuses: [],
  },
};

export function getOrderStatusMeta(
  status: OrderStatus,
  locale: CustomerLocale,
): {
  label: string;
  description: string;
  badgeClass: string;
} {
  const meta = ORDER_STATUS_META[status];
  return {
    label: locale === "en" ? meta.labelEn : meta.labelTh,
    description: locale === "en" ? meta.descriptionEn : meta.descriptionTh,
    badgeClass: meta.badgeClass,
  };
}

export const ORDER_STEPPER_FLOW: OrderStatus[] = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "completed",
];

export const LINE_NOTIFY_STATUS_META: Record<
  LineNotifyStatus,
  { labelTh: string; badgeClass: string }
> = {
  pending: {
    labelTh: "รอส่ง LINE",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  sent: {
    labelTh: "ส่ง LINE สำเร็จ",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  failed: {
    labelTh: "ส่ง LINE ล้มเหลว",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  skipped: {
    labelTh: "ไม่ได้เปิดใช้ LINE",
    badgeClass: "bg-stone-100 text-stone-600 border-stone-200",
  },
};
