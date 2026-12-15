export type CustomerLocale = "th" | "en";

export const CUSTOMER_LANG_STORAGE_KEY = "qr_customer_lang";

export function normalizeLocale(
  value: string | null | undefined,
): CustomerLocale {
  if (!value) return "th";
  const cleaned = value.trim().toLowerCase();
  if (cleaned === "en" || cleaned.startsWith("en-") || cleaned.startsWith("en_")) {
    return "en";
  }
  return "th";
}

export interface QuickSpecialChip {
  id: string;
  th: string;
  en: string;
}

export const QUICK_SPECIAL_CHIPS: readonly QuickSpecialChip[] = [
  { id: "no-veggies", th: "ไม่ใส่ผัก", en: "No vegetables" },
  { id: "separate-soup", th: "แยกน้ำแกง", en: "Curry/soup on the side" },
  { id: "no-chili", th: "ไม่ใส่พริก", en: "No chili" },
  { id: "extra-noodles", th: "เพิ่มเส้น", en: "Extra noodles" },
] as const;

export function getQuickChipInsertValue(
  chip: QuickSpecialChip,
  locale: CustomerLocale,
): string {
  return locale === "en" ? `${chip.en} (${chip.th})` : chip.th;
}

export function isQuickChipSelected(
  specialInstructions: string,
  chip: QuickSpecialChip,
): boolean {
  const parts = specialInstructions
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const enTagged = `${chip.en} (${chip.th})`;
  return (
    parts.includes(chip.th) ||
    parts.includes(chip.en) ||
    parts.includes(enTagged)
  );
}

export function toggleQuickChipInText(
  specialInstructions: string,
  chip: QuickSpecialChip,
  locale: CustomerLocale,
): string {
  const parts = specialInstructions
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const enTagged = `${chip.en} (${chip.th})`;
  const variants = new Set([chip.th, chip.en, enTagged]);
  const exists = parts.some((p) => variants.has(p));

  if (exists) {
    return parts.filter((p) => !variants.has(p)).join(", ");
  }
  return [...parts, getQuickChipInsertValue(chip, locale)].join(", ");
}

export const TH_TO_EN_FALLBACK_DICTIONARY: Record<string, string> = {
  // Restaurant
  "ร้านขนมจีนบ้านเรา": "Baan Rao Kanom Jeen",
  "ขนมจีนเส้นสดทำใหม่ทุกวัน น้ำแกงสูตรต้นตำรับเข้มข้น เสิร์ฟพร้อมผักสดปลอดสาร":
    "Fresh handmade rice noodles made daily with authentic Northern & Thai curries, served with pesticide-free fresh vegetables.",
  "123 ถนนนิมมานเหมินท์ ต.สุเทพ อ.เมือง จ.เชียงใหม่":
    "123 Nimmanhaemin Rd, Suthep, Mueang, Chiang Mai",

  // Categories
  "ขนมจีน": "Kanom Jeen (Thai Rice Noodles)",
  "ขนมจีนเส้นสดพร้อมน้ำแกงสูตรต้นตำรับ ปรับแต่งเนื้อสัตว์และความเผ็ดได้":
    "Fresh rice noodles with authentic Thai curries — customize your protein and spice level",
  "เพิ่มเติม / Add-ons": "Add-ons & Sides",
  "เพิ่มเนื้อสัตว์ ผักสด แคบหมู ไข่ต้ม และเส้นขนมจีน":
    "Extra meats, fresh vegetables, crispy pork rinds, boiled eggs, and extra noodles",
  "เครื่องดื่ม": "Drinks",
  "เครื่องดื่มเย็นชื่นใจ ดับความเผ็ดร้อน":
    "Refreshing iced drinks to cool down the spice",

  // Menu items
  "ขนมจีนน้ำเงี้ยว":
    "Kanom Jeen Nam Ngiao (Northern Thai Pork & Tomato Noodle Soup)",
  "น้ำเงี้ยวสูตรต้นตำรับเชียงใหม่ เคี่ยวกับดอกงิ้วและถั่วเน่าแผ่น เสิร์ฟพร้อมเลือดหมูนุ่มและผักสด":
    "Authentic Chiang Mai recipe simmered with red cotton tree flowers and fermented soybean, served with tender pork blood jelly and fresh herbs",
  "ขนมจีนแกงเขียวหวาน": "Kanom Jeen Green Curry",
  "พริกแกงเขียวหวานโขลกสด หอมใบโหระพาและกะทิคั้นสด เข้มข้นกลมกล่อม เสิร์ฟพร้อมมะเขือเปราะและพริกชี้ฟ้า":
    "Freshly pounded green curry paste fragrant with sweet basil and rich coconut milk, served with Thai eggplant and chili",
  "ขนมจีนน้ำยากะทิ": "Kanom Jeen Coconut Fish Curry (Nam Ya Kati)",
  "น้ำยากะทิปลาช่อนนาเนื้อฟู หอมกระชายและสมุนไพรไทย ราดบนเส้นขนมจีนแป้งหมักนุ่มเหนียว":
    "Rich coconut curry with fluffy snakehead fish, aromatic fingerroot and Thai herbs poured over soft fermented rice noodles",
  "ขนมจีนน้ำยาป่า": "Kanom Jeen Spicy Jungle Fish Curry (Nam Ya Pa)",
  "น้ำยาป่าแซ่บถึงใจ หอมปลาร้าต้มสุกสะอาดและกระชายตำละเอียด ไร้กะทิ ทานคู่ผักสดกรอบ":
    "Bold, spicy clear herb curry with aromatic fermented fish sauce and fingerroot (no coconut milk), paired with crisp fresh vegetables",
  "เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น": "Extra Meat / Braised Chicken Feet",
  "ตักแยกถ้วยสำหรับเติมความอร่อยในชามโปรด เลือกได้ตามต้องการ":
    "Served in a separate side bowl to add to your favorite dish",
  "ชุดผักสดและผักดองเพิ่ม": "Extra Fresh Herbs & Pickled Mustard Greens",
  "ถั่วงอก ใบแมงลัก ถั่วฝักยาว กะหล่ำปลีซอย และผักกาดดองล้างสะอาด":
    "Bean sprouts, lemon basil, yardlong beans, shredded cabbage, and pickled mustard greens",
  "แคบหมูและไข่ต้ม": "Crispy Pork Rinds & Soft-Boiled Egg",
  "แคบหมูไร้มันทอดกรอบใหม่ๆ คู่ไข่ต้มยางมะตูม 1 ฟอง":
    "Freshly fried lean crispy pork rinds paired with 1 soft-boiled egg",
  "ขนมจีนเส้นสดเพิ่ม": "Extra Fresh Rice Noodles",
  "เส้นขนมจีนจับพอดีคำ 2 จับ เสิร์ฟในจานแยก":
    "2 portions of bite-sized fresh rice noodles served on a separate plate",
  "ชาไทยโบราณ": "Traditional Thai Iced Tea",
  "ชาไทยชงสดเข้มข้น หอมกลิ่นใบชาแท้ หวานมันกลมกล่อม":
    "Freshly brewed rich Thai tea, fragrant, creamy, and perfectly balanced",
  "น้ำเก๊กฮวยเย็น": "Iced Chrysanthemum Tea",
  "เก๊กฮวยดอกเหลืองต้มสด หวานอ่อนชื่นใจ ช่วยดับเผ็ดได้ดี":
    "Freshly brewed lightly sweetened chrysanthemum tea, refreshing and great for cooling down spice",

  // Option group names
  "เลือกเนื้อสัตว์": "Choose Protein",
  "เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก": "Choose Protein / Main Topping",
  "เลือกชนิดเนื้อสัตว์เพิ่ม": "Choose Extra Meat",
  "ระดับความเผ็ด": "Spice Level",
  "เครื่องเคียง / เพิ่มเติม": "Side Dishes / Add-ons",
  "ระดับความหวาน": "Sweetness Level",

  // Option values & admin presets
  "หมูสับ + ซี่โครงหมูอ่อน": "Minced Pork & Soft Pork Ribs",
  "เนื้อน่องลายตุ๋น": "Braised Beef Shank",
  "ไก่สับ + เลือดไก่": "Minced Chicken & Chicken Blood Jelly",
  "พิเศษรวมมิตรหมูและซี่โครง": "Special Pork & Ribs Combo",
  "ไก่เนื้อนุ่ม": "Tender Chicken",
  "หมูนุ่ม": "Tender Pork",
  "ลูกชิ้นปลากรายแท้": "Authentic Clown Knifefish Balls",
  "เนื้อน่องลาย": "Beef Shank",
  "เนื้อปลาช่อนล้วน": "Pure Snakehead Fish",
  "ปลาช่อน + ลูกชิ้นปลา": "Snakehead Fish & Fish Balls",
  "ปลาช่อน + ตีนไก่ตุ๋น": "Snakehead Fish & Braised Chicken Feet",
  "เนื้อปลาดุก + ลูกชิ้นปลา": "Catfish & Fish Balls",
  "ตีนไก่ตุ๋นเปื่อย": "Tender Braised Chicken Feet",
  "เนื้อปลา + ตีนไก่พิเศษ": "Special Fish & Chicken Feet",
  "ตีนไก่ตุ๋น (4 ชิ้น)": "Braised Chicken Feet (4 pcs)",
  "ซี่โครงหมูอ่อนตุ๋น": "Braised Soft Pork Ribs",
  "ลูกชิ้นปลากรายลวก": "Boiled Clown Knifefish Balls",
  "ไม่เผ็ด": "Not Spicy",
  "เผ็ดน้อย": "Mild",
  "เผ็ดกลาง": "Medium Spicy",
  "เผ็ดมาก": "Very Spicy",
  "เพิ่มเส้นขนมจีน": "Extra Rice Noodles",
  "ไข่ต้มยางมะตูม": "Soft-Boiled Egg",
  "แคบหมูกรอบ": "Crispy Pork Rinds",
  "ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)": "Braised Chicken Feet (3 pcs)",
  "หวานปกติ (100%)": "Normal Sweet (100%)",
  "หวานน้อย (50%)": "Less Sweet (50%)",
  "ไม่หวาน (0%)": "Unsweetened (0%)",
  "หมูสับ": "Minced Pork",
  "ไก่": "Chicken",
  "เนื้อตุ๋น": "Braised Beef",
};

export function localizeText(
  thText: string,
  enText: string | null | undefined,
  locale: CustomerLocale,
): string {
  if (locale === "th") return thText;
  const trimmedEn = enText?.trim();
  if (trimmedEn) return trimmedEn;
  const fallback = TH_TO_EN_FALLBACK_DICTIONARY[thText.trim()];
  return fallback ?? thText;
}

export function localizeOptionalText(
  thText: string | null | undefined,
  enText: string | null | undefined,
  locale: CustomerLocale,
): string | null {
  if (locale === "th") {
    return thText?.trim() || null;
  }
  const trimmedEn = enText?.trim();
  if (trimmedEn) return trimmedEn;
  const trimmedTh = thText?.trim();
  if (!trimmedTh) return null;
  return TH_TO_EN_FALLBACK_DICTIONARY[trimmedTh] ?? trimmedTh;
}

export function translatePublicApiError(
  rawError: string | null | undefined,
  locale: CustomerLocale,
): string {
  const msg = rawError?.trim() || "";
  if (locale === "th") {
    return msg || "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง";
  }
  if (!msg) {
    return "An unexpected error occurred. Please try again.";
  }

  if (msg.includes("ส่งคำสั่งซื้อบ่อยเกินไป")) {
    return "Too many order requests. Please wait a moment and try again.";
  }
  if (msg === "ไม่พบข้อมูลร้านอาหาร") {
    return "Restaurant not found.";
  }
  if (msg.includes("พบรายการอาหารที่ไม่มีอยู่ในร้าน")) {
    return "Some menu items are no longer available. Please refresh the menu.";
  }
  if (msg === "กรุณาเลือกอาหารอย่างน้อย 1 รายการ") {
    return "Please select at least 1 menu item.";
  }
  if (msg === "ไม่พบข้อมูลออเดอร์") {
    return "Order not found.";
  }
  if (msg === "ไม่มีสิทธิ์เข้าถึงข้อมูลออเดอร์นี้") {
    return "You do not have permission to view this order.";
  }
  if (msg === "ไม่สามารถโหลดข้อมูลออเดอร์ได้") {
    return "Unable to load order details.";
  }
  if (msg === "ไม่สามารถบันทึกคำสั่งซื้อได้ กรุณาลองใหม่") {
    return "Could not place your order. Please try again.";
  }
  if (msg === "รูปแบบข้อมูลไม่ถูกต้อง" || msg === "ข้อมูลคำสั่งซื้อไม่ครบถ้วน") {
    return "Invalid or incomplete order details.";
  }

  const soldOutMatch = msg.match(/^ขออภัย\s*"(.+)"\s*หมดชั่วคราวแล้ว$/);
  if (soldOutMatch) {
    return `Sorry, "${localizeText(soldOutMatch[1], null, "en")}" is temporarily sold out.`;
  }

  const optionUnavailableMatch = msg.match(
    /^ตัวเลือกที่เลือกสำหรับ\s*"(.+)"\s*ไม่พร้อมใช้งาน$/,
  );
  if (optionUnavailableMatch) {
    return `Selected option for "${localizeText(optionUnavailableMatch[1], null, "en")}" is unavailable.`;
  }

  const optionMismatchMatch = msg.match(
    /^ตัวเลือกไม่ตรงกับรายการ\s*"(.+)"$/,
  );
  if (optionMismatchMatch) {
    return `Selected option does not match "${localizeText(optionMismatchMatch[1], null, "en")}".`;
  }

  const optionRequiredMatch = msg.match(
    /^กรุณาเลือก\s*"(.+)"\s*สำหรับเมนู\s*"(.+)"$/,
  );
  if (optionRequiredMatch) {
    return `Please select "${localizeText(optionRequiredMatch[1], null, "en")}" for "${localizeText(optionRequiredMatch[2], null, "en")}".`;
  }

  const optionSingleMatch = msg.match(
    /^"(.+)"\s*ของ\s*"(.+)"\s*เลือกได้เพียง 1 รายการ$/,
  );
  if (optionSingleMatch) {
    return `Only 1 selection is allowed for "${localizeText(optionSingleMatch[1], null, "en")}" on "${localizeText(optionSingleMatch[2], null, "en")}".`;
  }

  const optionMaxMatch = msg.match(
    /^"(.+)"\s*ของ\s*"(.+)"\s*เลือกได้สูงสุด\s*(\d+)\s*รายการ$/,
  );
  if (optionMaxMatch) {
    return `Up to ${optionMaxMatch[3]} selections are allowed for "${localizeText(optionMaxMatch[1], null, "en")}" on "${localizeText(optionMaxMatch[2], null, "en")}".`;
  }

  // If message is already ASCII/English, return as-is
  if (!/[\u0E00-\u0E7F]/.test(msg)) {
    return msg;
  }

  return "Could not submit your order. Please review your items and try again.";
}

export const CUSTOMER_TEXT = {
  th: {
    backLabel: "ย้อนกลับ",
    telPrefix: "โทร",
    tableLabel: (table: string) => `โต๊ะ ${table}`,
    ordersBtn: "ออเดอร์",
    ordersAriaLabel: "ประวัติและสถานะออเดอร์",
    cartAriaLabel: "ตะกร้าสินค้า",
    languageSwitchAria: "เปลี่ยนภาษา",
    bannerSubtitle: "เมนูอาหารออนไลน์ • สั่งอาหารผ่าน QR",
    welcomePrefix: "ยินดีต้อนรับสู่",
    searchPlaceholder: "ค้นหาเมนู เช่น น้ำเงี้ยว, แกงเขียวหวาน, แคบหมู...",
    clearSearchAria: "ล้างคำค้นหา",
    categoriesNavAria: "หมวดหมู่อาหาร",
    allCategory: "ทั้งหมด",
    noSearchResultsTitle: "ไม่พบเมนูที่ตรงกับคำค้นหา",
    noSearchResultsHint: "ลองล้างคำค้นหาหรือเลือกดูหมวดหมู่อื่น",
    viewAllMenu: "ดูเมนูทั้งหมด",
    viewCategory: "ดูหมวดนี้",
    addedToCartToast: (name: string) => `เพิ่ม "${name}" ลงตะกร้าแล้ว`,
    footerTagline: "สั่งอาหารง่าย สะดวก ปลอดภัย",
    adminLink: "สำหรับเจ้าของร้าน (Admin Dashboard)",
    soldOut: "หมดชั่วคราว",
    unavailable: "ไม่พร้อมขาย",
    noImage: "ไม่มีรูปภาพ",
    customizable: "เลือกปรุงได้",
    startingFrom: "เริ่มต้น",
    orderNow: "สั่งเมนูนี้",
    defaultCategoryTitle: "หมวดหมู่",
    allMenuTab: "เมนูทั้งหมด",
    emptyCategoryTitle: "ยังไม่มีรายการอาหารในหมวดหมู่นี้",
    backToMainMenu: "กลับหน้าเมนูหลัก",
    backToMenuAria: "กลับหน้าเมนู",
    optionRequired: "จำเป็นต้องเลือก",
    optionUpTo: (max: number) => `เลือกได้สูงสุด ${max} อย่าง`,
    optionMultiple: "เลือกเพิ่มเติมได้",
    optionOptional: "ไม่บังคับ",
    free: "ฟรี",
    specialRequestsTitle: "คำขอพิเศษ / หมายเหตุเพิ่มเติม",
    specialRequestsHint:
      "เลือกข้อความด่วนหรือพิมพ์ระบุความต้องการเพิ่มเติมถึงครัว",
    specialRequestsPlaceholder:
      "เช่น ไม่ใส่ผัก, แยกน้ำแกง, ไม่ใส่พริก, เพิ่มเส้น...",
    errItemUnavailable: "ขออภัย รายการนี้หมดชั่วคราว",
    errOptionRequired: (name: string, min: number) =>
      `กรุณาเลือก "${name}" อย่างน้อย ${min} รายการ`,
    errOptionMax: (name: string, max: number) =>
      `หัวข้อ "${name}" เลือกได้สูงสุด ${max} รายการ`,
    decreaseQtyAria: "ลดจำนวน",
    increaseQtyAria: "เพิ่มจำนวน",
    addedBtn: "เพิ่มลงตะกร้าแล้ว ✓",
    addToCartBtn: "เพิ่มลงตะกร้า",
    viewCartWithCount: (n: number) => `ดูตะกร้าสินค้า (${n} รายการ)`,
    reviewAndOrder: "ตรวจสอบรายการและยืนยันสั่งอาหาร",
    backToMenuBtn: "← กลับหน้าเมนู",
    cartTitle: "ตะกร้าสินค้า",
    clearCartBtn: "ล้างตะกร้า",
    loadingCart: "กำลังโหลดตะกร้าสินค้า...",
    emptyCartTitle: "ตะกร้าของคุณยังว่างอยู่",
    emptyCartSubtitle:
      "เลือกเมนูขนมจีนและเครื่องเคียงที่คุณชื่นชอบเพื่อเริ่มสั่งอาหาร",
    browseMenuBtn: "เลือกดูเมนูอาหาร",
    removeItemAria: (name: string) => `ลบ ${name}`,
    basePriceLabel: "ราคาพื้นฐาน",
    optionsPlusLabel: "ตัวเลือกเพิ่มเติม",
    specialLabel: "คำขอพิเศษ",
    orderDetailsTitle: "ข้อมูลการสั่งอาหาร",
    tableNumberLabel: "หมายเลขโต๊ะ (Table)",
    tableNumberPlaceholder: "เช่น 5 หรือ กลับบ้าน",
    customerNameLabel: "ชื่อผู้สั่ง (ไม่บังคับ)",
    customerNamePlaceholder: "เช่น คุณสมชาย",
    customerNoteLabel: "หมายเหตุถึงร้าน (ไม่บังคับ)",
    customerNotePlaceholder: "เช่น ขอช้อนส้อม 2 ชุด, เสิร์ฟพร้อมกัน",
    totalItemsLabel: "จำนวนทั้งหมด",
    itemsCount: (n: number) => `${n} รายการ`,
    netTotalLabel: "ยอดรวมสุทธิ",
    submittingOrder: "กำลังส่งออเดอร์เข้าครัว...",
    confirmOrderBtn: "ยืนยันและส่งออเดอร์",
    networkError: "การเชื่อมต่อขัดข้อง กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่",
    submitFailedFallback: "ไม่สามารถส่งคำสั่งซื้อได้ กรุณาลองใหม่อีกครั้ง",
    orderHistoryTitle: "ประวัติและสถานะออเดอร์",
    refreshStatusAria: "รีเฟรชสถานะ",
    loadingOrders: "กำลังโหลดประวัติออเดอร์...",
    noOrdersTitle: "ยังไม่มีประวัติการสั่งอาหาร",
    noOrdersSubtitle: "ออเดอร์ที่คุณสั่งจากอุปกรณ์นี้จะแสดงสถานะล่าสุดที่นี่",
    tapForDetails: "แตะเพื่อดูรายละเอียด →",
    orderStatusTitle: "สถานะคำสั่งซื้อ",
    historyShortBtn: "ประวัติ",
    loadingOrderDetail: "กำลังตรวจสอบข้อมูลออเดอร์...",
    missingTokenError:
      "ไม่พบโทเค็นยืนยันออเดอร์ กรุณาเปิดจากประวัติออเดอร์ของคุณ",
    orderNotFound: "ไม่พบออเดอร์นี้",
    orderNumberLabel: "หมายเลขคำสั่งซื้อ",
    orderedAtLabel: "สั่งเมื่อ",
    refreshOrderBtn: "อัปเดตสถานะ",
    progressTitle: "ขั้นตอนการเตรียมอาหาร",
    orderedItemsTitle: "รายการอาหารที่สั่ง",
    customerNamePrefix: "ชื่อผู้สั่ง",
    customerNotePrefix: "หมายเหตุ",
    subtotalLabel: "รวมรายการ",
    discountLabel: "ส่วนลด",
    compedFreeLabel: "ฟรี (ร้านแถม/แก้ไข)",
    grandTotalLabel: "ยอดรวมทั้งสิ้น",
    orderMoreBtn: "สั่งอาหารเพิ่ม",
    viewHistoryBtn: "ดูประวัติออเดอร์",
    cannotLoadOrder: "ไม่สามารถโหลดข้อมูลออเดอร์ได้",
    serverConnError: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้",
  },
  en: {
    backLabel: "Back",
    telPrefix: "Tel",
    tableLabel: (table: string) => `Table ${table}`,
    ordersBtn: "Orders",
    ordersAriaLabel: "Order history and status",
    cartAriaLabel: "Shopping cart",
    languageSwitchAria: "Switch language",
    bannerSubtitle: "Online Menu • QR Table Ordering",
    welcomePrefix: "Welcome to",
    searchPlaceholder: "Search menu, e.g. Nam Ngiao, Green Curry, Pork Rinds...",
    clearSearchAria: "Clear search",
    categoriesNavAria: "Menu categories",
    allCategory: "All",
    noSearchResultsTitle: "No matching dishes found",
    noSearchResultsHint: "Try clearing your search or choosing another category",
    viewAllMenu: "View All Dishes",
    viewCategory: "View all",
    addedToCartToast: (name: string) => `Added "${name}" to cart`,
    footerTagline: "Easy, fast & contactless QR ordering",
    adminLink: "Restaurant Staff & Owner Login (Admin)",
    soldOut: "Sold Out",
    unavailable: "Unavailable",
    noImage: "No image",
    customizable: "Customizable",
    startingFrom: "From",
    orderNow: "Add",
    defaultCategoryTitle: "Category",
    allMenuTab: "All Dishes",
    emptyCategoryTitle: "No dishes in this category yet",
    backToMainMenu: "Back to Full Menu",
    backToMenuAria: "Back to menu",
    optionRequired: "Required",
    optionUpTo: (max: number) => `Up to ${max}`,
    optionMultiple: "Add extras",
    optionOptional: "Optional",
    free: "Free",
    specialRequestsTitle: "Special Requests / Notes",
    specialRequestsHint:
      "Tap quick tags or type extra instructions for the kitchen",
    specialRequestsPlaceholder:
      "e.g. No vegetables, curry on the side, no chili...",
    errItemUnavailable: "Sorry, this item is temporarily sold out",
    errOptionRequired: (name: string, min: number) =>
      `Please select at least ${min} option(s) for "${name}"`,
    errOptionMax: (name: string, max: number) =>
      `You can select up to ${max} option(s) for "${name}"`,
    decreaseQtyAria: "Decrease quantity",
    increaseQtyAria: "Increase quantity",
    addedBtn: "Added to Cart ✓",
    addToCartBtn: "Add to Cart",
    viewCartWithCount: (n: number) =>
      `View Cart (${n} ${n === 1 ? "item" : "items"})`,
    reviewAndOrder: "Review your items & place order",
    backToMenuBtn: "← Back to Menu",
    cartTitle: "Your Cart",
    clearCartBtn: "Clear All",
    loadingCart: "Loading your cart...",
    emptyCartTitle: "Your cart is empty",
    emptyCartSubtitle:
      "Browse our fresh Thai rice noodles, curries, and sides to start ordering.",
    browseMenuBtn: "Browse Menu",
    removeItemAria: (name: string) => `Remove ${name}`,
    basePriceLabel: "Base",
    optionsPlusLabel: "Options",
    specialLabel: "Note",
    orderDetailsTitle: "Order Details",
    tableNumberLabel: "Table Number",
    tableNumberPlaceholder: "e.g. 5 or Takeaway",
    customerNameLabel: "Your Name (Optional)",
    customerNamePlaceholder: "e.g. Alex",
    customerNoteLabel: "Note to Restaurant (Optional)",
    customerNotePlaceholder: "e.g. 2 sets of cutlery, serve together",
    totalItemsLabel: "Total Items",
    itemsCount: (n: number) => `${n} ${n === 1 ? "item" : "items"}`,
    netTotalLabel: "Total",
    submittingOrder: "Sending order to kitchen...",
    confirmOrderBtn: "Place Order",
    networkError:
      "Connection error. Please check your internet connection and try again.",
    submitFailedFallback: "Could not submit your order. Please try again.",
    orderHistoryTitle: "Order History & Status",
    refreshStatusAria: "Refresh status",
    loadingOrders: "Loading your orders...",
    noOrdersTitle: "No orders yet",
    noOrdersSubtitle:
      "Orders placed from this device will appear here with live kitchen status.",
    tapForDetails: "Tap to view details →",
    orderStatusTitle: "Order Status",
    historyShortBtn: "History",
    loadingOrderDetail: "Checking order details...",
    missingTokenError:
      "Order confirmation token missing. Please open this order from your Order History.",
    orderNotFound: "Order not found",
    orderNumberLabel: "Order Number",
    orderedAtLabel: "Ordered",
    refreshOrderBtn: "Refresh",
    progressTitle: "Order Progress",
    orderedItemsTitle: "Ordered Items",
    customerNamePrefix: "Name",
    customerNotePrefix: "Note",
    subtotalLabel: "Subtotal",
    discountLabel: "Discount",
    compedFreeLabel: "Free (Comp)",
    grandTotalLabel: "Grand Total",
    orderMoreBtn: "Order More",
    viewHistoryBtn: "Order History",
    cannotLoadOrder: "Unable to load order details",
    serverConnError: "Unable to connect to the server",
  },
} as const;
