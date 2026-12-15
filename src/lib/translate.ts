import { TH_TO_EN_FALLBACK_DICTIONARY } from "./i18n";

export type TranslationProvider =
  | "dictionary"
  | "google"
  | "mymemory"
  | "fallback"
  | "none";

export interface TranslateBatchOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  allowNetwork?: boolean;
}

export interface TranslateBatchResult {
  translations: Array<string | null>;
  providers: TranslationProvider[];
}

const THAI_CHAR_REGEX = /[\u0E00-\u0E7F]/;

export function hasThaiCharacters(text: string): boolean {
  return THAI_CHAR_REGEX.test(text);
}

export const TH_CULINARY_EN_DICTIONARY: Record<string, string> = {
  ...TH_TO_EN_FALLBACK_DICTIONARY,
  // Categories & Sections
  "ของหวาน": "Desserts",
  "ขนมหวาน": "Thai Desserts",
  "อาหารทานเล่น": "Appetizers & Snacks",
  "ของทานเล่น": "Appetizers & Snacks",
  "เมนูแนะนำ": "Recommended",
  "อาหารจานเดียว": "Single-Plate Dishes",
  "ก๋วยเตี๋ยว": "Noodle Soups",
  "ยำ / ส้มตำ": "Thai Salads & Som Tum",
  "ยำและส้มตำ": "Thai Salads & Som Tum",
  "ส้มตำ": "Papaya Salad (Som Tum)",
  "เครื่องเคียง": "Side Dishes",
  "กับข้าว": "Sharing Dishes",
  "อาหารเหนือ": "Northern Thai Dishes",
  "กาแฟและชา": "Coffee & Tea",

  // Northern & Popular Thai Dishes
  "ข้าวซอยไก่": "Khao Soi Gai (Northern Thai Curry Noodles with Chicken)",
  "ข้าวซอยเนื้อ": "Khao Soi Beef (Northern Thai Curry Noodles with Beef)",
  "ข้าวซอยหมู": "Khao Soi Pork (Northern Thai Curry Noodles with Pork)",
  "ข้าวซอย": "Khao Soi (Northern Thai Curry Noodles)",
  "ส้มตำไทย": "Som Tum Thai (Thai Papaya Salad)",
  "ส้มตำปูปลาร้า": "Som Tum Pu Pla Ra (Papaya Salad with Crab & Fermented Fish)",
  "ตำไทย": "Thai Papaya Salad",
  "ตำปูปลาร้า": "Papaya Salad with Crab & Fermented Fish",
  "ผัดไทย": "Pad Thai",
  "ผัดไทยกุ้งสด": "Pad Thai with Fresh Shrimp",
  "ข้าวผัด": "Fried Rice",
  "ข้าวผัดหมู": "Pork Fried Rice",
  "ข้าวผัดไก่": "Chicken Fried Rice",
  "ข้าวผัดกุ้ง": "Shrimp Fried Rice",
  "ข้าวผัดปู": "Crab Fried Rice",
  "ต้มยำกุ้ง": "Tom Yum Goong (Spicy & Sour Prawn Soup)",
  "ต้มข่าไก่": "Tom Kha Gai (Coconut Chicken Soup)",
  "กะเพราหมูสับ": "Stir-Fried Minced Pork with Holy Basil",
  "ผัดกะเพราหมูสับ": "Stir-Fried Minced Pork with Holy Basil",
  "กะเพราหมูกรอบ": "Stir-Fried Crispy Pork Belly with Holy Basil",
  "กะเพราไก่": "Stir-Fried Chicken with Holy Basil",
  "กะเพราเนื้อ": "Stir-Fried Beef with Holy Basil",
  "แกงเขียวหวานไก่": "Green Curry with Chicken",
  "แกงเขียวหวานหมู": "Green Curry with Pork",
  "แกงเขียวหวานเนื้อ": "Green Curry with Beef",
  "แกงมัสมั่นไก่": "Massaman Chicken Curry",
  "ไก่ทอด": "Fried Chicken",
  "ปีกไก่ทอด": "Fried Chicken Wings",
  "คอหมูย่าง": "Grilled Pork Neck",
  "ลาบหมู": "Spicy Minced Pork Salad (Larb Moo)",
  "น้ำตกหมู": "Spicy Grilled Pork Salad (Nam Tok Moo)",
  "หมูยอ": "Vietnamese Pork Sausage (Moo Yor)",
  "หมูยอลวก": "Steamed Pork Sausage (Moo Yor)",
  "ไส้อั่ว": "Northern Thai Herb Sausage (Sai Ua)",
  "น้ำพริกหนุ่ม": "Northern Thai Green Chili Dip (Nam Prik Noom)",
  "แคบหมู": "Crispy Pork Rinds",
  "หมูทอด": "Fried Pork",
  "ก๋วยเตี๋ยวต้มยำ": "Tom Yum Noodle Soup",
  "ก๋วยเตี๋ยวเนื้อ": "Beef Noodle Soup",
  "ก๋วยเตี๋ยวหมู": "Pork Noodle Soup",

  // Sides, Eggs & Rice
  "ข้าวเหนียว": "Sticky Rice",
  "ข้าวสวย": "Steamed Jasmine Rice",
  "ข้าวเปล่า": "Steamed Rice",
  "ไข่ดาว": "Fried Egg",
  "ไข่เจียว": "Thai Omelette",
  "ไข่ต้ม": "Boiled Egg",
  "ไข่ลวก": "Soft-Boiled Egg",
  "ผักสด": "Fresh Vegetables",
  "ผักดอง": "Pickled Mustard Greens",

  // Drinks & Desserts
  "น้ำเปล่า": "Drinking Water",
  "น้ำแร่": "Mineral Water",
  "น้ำแข็ง": "Ice",
  "น้ำแข็งเปล่า": "Cup of Ice",
  "ชาเขียวเย็น": "Iced Thai Green Tea",
  "ชาเย็น": "Iced Thai Milk Tea",
  "ชามะนาว": "Iced Lemon Tea",
  "ชาดำเย็น": "Iced Black Tea",
  "กาแฟเย็น": "Iced Coffee",
  "โอเลี้ยง": "Thai Iced Black Coffee (Oliang)",
  "น้ำมะนาว": "Fresh Lime Juice",
  "น้ำอัญชันมะนาว": "Butterfly Pea Lime Tea",
  "น้ำลำไย": "Iced Longan Drink",
  "น้ำกระเจี๊ยบ": "Iced Roselle Drink",
  "น้ำอัดลม": "Soft Drink",
  "โค้ก": "Coca-Cola",
  "บัวลอย": "Thai Rice Balls in Sweet Coconut Milk (Bua Loy)",
  "ข้าวเหนียวมะม่วง": "Mango Sticky Rice",
  "ลอดช่อง": "Pandan Rice Noodles in Coconut Milk (Lod Chong)",
  "ทับทิมกรอบ": "Crispy Water Chestnuts in Coconut Milk (Tub Tim Krob)",
  "ไอศกรีมกะทิ": "Coconut Ice Cream",

  // Proteins, Toppings & Common Option Groups/Values
  "หมูกรอบ": "Crispy Pork Belly",
  "หมูเด้ง": "Bouncy Minced Pork",
  "หมูตุ๋น": "Braised Pork",
  "ซี่โครงหมู": "Pork Ribs",
  "เลือดหมู": "Pork Blood Jelly",
  "ตีนไก่": "Chicken Feet",
  "น่องไก่": "Chicken Drumstick",
  "กุ้ง": "Shrimp",
  "กุ้งสด": "Fresh Shrimp",
  "ทะเล": "Seafood",
  "ปลาหมึก": "Squid",
  "ปลา": "Fish",
  "ลูกชิ้นปลา": "Fish Balls",
  "ลูกชิ้นหมู": "Pork Balls",
  "ลูกชิ้นเนื้อ": "Beef Balls",
  "เนื้อวัว": "Beef",
  "เนื้อ": "Beef",
  "หมู": "Pork",
  "เป็ด": "Duck",
  "เต้าหู้": "Tofu",
  "มังสวิรัติ": "Vegetarian",
  "เจ": "Vegan",
  "พิเศษ": "Special / Large",
  "ธรรมดา": "Regular",
  "จัมโบ้": "Jumbo",
  "แยกน้ำ": "Soup/Sauce on the Side",
  "ไม่ใส่ผงชูรส": "No MSG",
  "ไม่ใส่กระเทียมเจียว": "No Fried Garlic",
  "ไม่ใส่ถั่ว": "No Peanuts",
  "ระดับน้ำแข็ง": "Ice Level",
  "น้ำแข็งปกติ": "Normal Ice",
  "น้ำแข็งน้อย": "Less Ice",
  "ไม่ใส่น้ำแข็ง": "No Ice",
  "ขนาด": "Size",
  "ขนาดอาหาร": "Size",
  "เพิ่มท็อปปิ้ง": "Add Toppings",
  "เลือกท็อปปิ้ง": "Choose Toppings",
  "เลือกเส้น": "Choose Noodles",
  "เส้นเล็ก": "Thin Rice Noodles",
  "เส้นใหญ่": "Wide Rice Noodles",
  "เส้นหมี่": "Rice Vermicelli",
  "บะหมี่": "Egg Noodles",
  "วุ้นเส้น": "Glass Noodles",
  "เพิ่มข้าว": "Extra Rice",
  "หวานมาก": "Extra Sweet",
  "อร่อย": "Delicious",
};

const OFFLINE_TOKEN_GLOSSARY: Array<[string, string]> = Object.entries(
  TH_CULINARY_EN_DICTIONARY,
)
  .concat([
    ["ขนมจีน", "Kanom Jeen"],
    ["ข้าวซอย", "Khao Soi"],
    ["ต้มยำ", "Tom Yum"],
    ["แกงเขียวหวาน", "Green Curry"],
    ["ข้าวผัด", "Fried Rice"],
    ["กะเพรา", "Holy Basil Stir-Fry"],
    ["ส้มตำ", "Som Tum"],
    ["ก๋วยเตี๋ยว", "Noodle Soup"],
    ["เพิ่ม", "Extra"],
    ["ไม่ใส่", "No"],
    ["เย็น", "Iced"],
    ["ร้อน", "Hot"],
    ["ปั่น", "Smoothie"],
    ["สด", "Fresh"],
    ["ตุ๋น", "Braised"],
    ["ทอด", "Fried"],
    ["ย่าง", "Grilled"],
    ["ลวก", "Boiled"],
    ["ต้ม", "Boiled"],
    ["กรอบ", "Crispy"],
    ["นุ่ม", "Tender"],
    ["น้ำใส", "Clear Broth"],
    ["น้ำข้น", "Creamy Soup"],
    ["ตีนไก่", "Chicken Feet"],
    ["ไข่ต้ม", "Boiled Egg"],
    ["ไข่ดาว", "Fried Egg"],
    ["หมูสับ", "Minced Pork"],
    ["หมูกรอบ", "Crispy Pork Belly"],
    ["ไก่", "Chicken"],
    ["หมู", "Pork"],
    ["เนื้อ", "Beef"],
    ["ปลา", "Fish"],
    ["กุ้ง", "Shrimp"],
    ["ทะเล", "Seafood"],
    ["ผัก", "Vegetables"],
    ["พริก", "Chili"],
    ["เส้น", "Noodles"],
    ["และ", "&"],
    ["กับ", "with"],
    ["ใน", "in"],
    ["ซอส", "Sauce"],
    ["น้ำแกง", "Curry Soup"],
    ["น้ำ", "Drink"],
  ])
  .sort((a, b) => b[0].length - a[0].length);

const MAX_CACHE_SIZE = 500;
const translationCache = new Map<string, string>();

export function clearTranslationCache(): void {
  translationCache.clear();
}

function setCachedTranslation(source: string, translated: string): void {
  if (translationCache.has(source)) {
    translationCache.delete(source);
  } else if (translationCache.size >= MAX_CACHE_SIZE) {
    const oldest = translationCache.keys().next().value;
    if (oldest !== undefined) {
      translationCache.delete(oldest);
    }
  }
  translationCache.set(source, translated);
}

function getCachedTranslation(source: string): string | undefined {
  const hit = translationCache.get(source);
  if (hit !== undefined) {
    translationCache.delete(source);
    translationCache.set(source, hit);
  }
  return hit;
}

export function composeOfflineThaiFoodTranslation(
  input: string,
): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const exact = TH_CULINARY_EN_DICTIONARY[trimmed];
  if (exact) return exact;

  const tokens: string[] = [];
  let cursor = 0;

  while (cursor < trimmed.length) {
    const ch = trimmed[cursor];
    if (/\s/.test(ch)) {
      cursor += 1;
      continue;
    }

    if (/^[a-zA-Z0-9.,/()+\-%&]+/.test(trimmed.slice(cursor))) {
      const asciiMatch = trimmed
        .slice(cursor)
        .match(/^[a-zA-Z0-9.,/()+\-%&]+/)!;
      tokens.push(asciiMatch[0]);
      cursor += asciiMatch[0].length;
      continue;
    }

    let matched = false;
    for (const [thTerm, enTerm] of OFFLINE_TOKEN_GLOSSARY) {
      if (trimmed.startsWith(thTerm, cursor)) {
        tokens.push(enTerm);
        cursor += thTerm.length;
        matched = true;
        break;
      }
    }

    if (!matched) {
      return null;
    }
  }

  const combined = tokens.join(" ").replace(/\s+/g, " ").trim();
  if (!combined || hasThaiCharacters(combined)) {
    return null;
  }
  return combined;
}

function sanitizeForBatchLine(text: string): string {
  return text.replace(/\r?\n+/g, " ").trim();
}

function extractGoogleTranslatedText(data: unknown): string | null {
  if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
  const segments = data[0] as unknown[];
  const combined = segments
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
    .join("")
    .trim();
  return combined || null;
}

async function fetchGoogleGtxSingle(
  text: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<string | null> {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=th&tl=en&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetchImpl(url, {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return extractGoogleTranslatedText(data);
  } catch {
    return null;
  }
}

async function fetchGoogleGtxBatch(
  texts: string[],
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<Array<string | null>> {
  if (texts.length === 0) return [];
  if (texts.length === 1) {
    return [await fetchGoogleGtxSingle(texts[0], fetchImpl, timeoutMs)];
  }

  const sanitized = texts.map(sanitizeForBatchLine);
  const joined = sanitized.join("\n");

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=th&tl=en&dt=t&q=${encodeURIComponent(joined)}`;
    const res = await fetchImpl(url, {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      const data = await res.json();
      const translatedAll = extractGoogleTranslatedText(data);
      if (translatedAll) {
        const lines = translatedAll.split(/\r?\n/).map((line) => line.trim());
        if (lines.length === sanitized.length && lines.every(Boolean)) {
          return lines;
        }
      }
    }
  } catch {
    // Fall back to bounded individual requests below
  }

  // Fallback with concurrency limit of 3
  const results: Array<string | null> = new Array(sanitized.length).fill(null);
  let nextIdx = 0;

  const worker = async () => {
    while (nextIdx < sanitized.length) {
      const current = nextIdx++;
      results[current] = await fetchGoogleGtxSingle(
        sanitized[current],
        fetchImpl,
        timeoutMs,
      );
    }
  };

  const workerCount = Math.min(3, sanitized.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

async function fetchMyMemorySingle(
  text: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<string | null> {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=th|en`;
    const res = await fetchImpl(url, {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
    };
    if (data?.responseStatus !== 200) return null;
    const translated = data?.responseData?.translatedText?.trim();
    if (!translated || translated.toUpperCase().includes("MYMEMORY WARNING")) {
      return null;
    }
    return translated;
  } catch {
    return null;
  }
}

export async function translateBatchThaiToEnglish(
  texts: Array<string | null | undefined>,
  options?: TranslateBatchOptions,
): Promise<TranslateBatchResult> {
  const translations: Array<string | null> = new Array(texts.length).fill(null);
  const providers: TranslationProvider[] = new Array(texts.length).fill("none");

  const allowNetwork =
    options?.allowNetwork ??
    (options?.fetchImpl !== undefined || process.env.VITEST !== "true");
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 4500;

  const pendingIndicesBySource = new Map<string, number[]>();

  for (let i = 0; i < texts.length; i++) {
    const raw = texts[i];
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (!trimmed) {
      translations[i] = null;
      providers[i] = "none";
      continue;
    }

    if (!hasThaiCharacters(trimmed)) {
      translations[i] = trimmed;
      providers[i] = "none";
      continue;
    }

    const dictHit = TH_CULINARY_EN_DICTIONARY[trimmed];
    if (dictHit) {
      translations[i] = dictHit;
      providers[i] = "dictionary";
      continue;
    }

    const cached = getCachedTranslation(trimmed);
    if (cached) {
      translations[i] = cached;
      providers[i] = "dictionary";
      continue;
    }

    const group = pendingIndicesBySource.get(trimmed) ?? [];
    group.push(i);
    pendingIndicesBySource.set(trimmed, group);
  }

  const uniquePending = Array.from(pendingIndicesBySource.keys());
  if (uniquePending.length === 0) {
    return { translations, providers };
  }

  const resolvedMap = new Map<
    string,
    { text: string | null; provider: TranslationProvider }
  >();

  if (allowNetwork) {
    for (let offset = 0; offset < uniquePending.length; offset += 20) {
      const chunk = uniquePending.slice(offset, offset + 20);
      const googleResults = await fetchGoogleGtxBatch(
        chunk,
        fetchImpl,
        timeoutMs,
      );

      for (let j = 0; j < chunk.length; j++) {
        const src = chunk[j];
        const gText = googleResults[j]?.trim() || null;
        if (gText && !hasThaiCharacters(gText)) {
          setCachedTranslation(src, gText);
          resolvedMap.set(src, { text: gText, provider: "google" });
          continue;
        }

        const mmText = await fetchMyMemorySingle(src, fetchImpl, timeoutMs);
        if (mmText && !hasThaiCharacters(mmText)) {
          setCachedTranslation(src, mmText);
          resolvedMap.set(src, { text: mmText, provider: "mymemory" });
          continue;
        }

        const offline = composeOfflineThaiFoodTranslation(src);
        if (offline) {
          resolvedMap.set(src, { text: offline, provider: "fallback" });
        } else {
          resolvedMap.set(src, { text: null, provider: "none" });
        }
      }
    }
  } else {
    for (const src of uniquePending) {
      const offline = composeOfflineThaiFoodTranslation(src);
      if (offline) {
        resolvedMap.set(src, { text: offline, provider: "fallback" });
      } else {
        resolvedMap.set(src, { text: null, provider: "none" });
      }
    }
  }

  for (const [src, indices] of pendingIndicesBySource.entries()) {
    const resolved = resolvedMap.get(src);
    if (!resolved) continue;
    for (const idx of indices) {
      translations[idx] = resolved.text;
      providers[idx] = resolved.provider;
    }
  }

  return { translations, providers };
}

export async function translateThaiToEnglish(
  text: string | null | undefined,
  options?: TranslateBatchOptions,
): Promise<string | null> {
  const result = await translateBatchThaiToEnglish([text], options);
  return result.translations[0] ?? null;
}
