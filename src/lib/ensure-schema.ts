import { pool } from "./db";

let ensured = false;
let inFlight: Promise<boolean> | null = null;

export function resetEnsureSchemaCache(): void {
  ensured = false;
  inFlight = null;
}

const CHECK_COLUMNS_SQL = `
  SELECT
    COUNT(*) FILTER (
      WHERE (table_name = 'restaurants' AND column_name IN ('name_en', 'description_en', 'address_en')) OR
            (table_name = 'categories' AND column_name IN ('name_en', 'description_en')) OR
            (table_name = 'menu_items' AND column_name IN ('name_en', 'description_en')) OR
            (table_name = 'menu_options' AND column_name = 'name_en') OR
            (table_name = 'menu_option_values' AND column_name = 'name_en') OR
            (table_name = 'order_items' AND column_name = 'item_name_en_snapshot') OR
            (table_name = 'order_item_options' AND column_name IN ('option_name_en_snapshot', 'value_name_en_snapshot'))
    )::int AS en_cnt,
    COUNT(*) FILTER (
      WHERE (table_name = 'orders' AND column_name IN ('discount_amount', 'adjustment_note', 'adjusted_by_name', 'adjusted_at')) OR
            (table_name = 'order_items' AND column_name IN ('is_comped', 'comp_reason'))
    )::int AS adj_cnt,
    EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = 'public'
        AND t.relname = 'menu_options'
        AND c.contype = 'c'
        AND pg_get_constraintdef(c.oid) LIKE '%option_type%'
        AND pg_get_constraintdef(c.oid) LIKE '%size%'
    ) AS size_ready
  FROM information_schema.columns
  WHERE table_schema = 'public'
`;

const ENSURE_OPTION_TYPE_SIZE_DDL_SQL = `
DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'menu_options'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%option_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.menu_options DROP CONSTRAINT IF EXISTS %I', con.conname);
  END LOOP;
END $$;

ALTER TABLE public.menu_options
  ADD CONSTRAINT chk_menu_options_type
  CHECK (option_type IN ('size', 'protein', 'spice', 'addon', 'custom'));
`;

const ENSURE_ORDER_ADJUSTMENTS_DDL_SQL = `
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS adjustment_note TEXT,
  ADD COLUMN IF NOT EXISTS adjusted_by_name TEXT,
  ADD COLUMN IF NOT EXISTS adjusted_at TIMESTAMPTZ;

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS is_comped BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS comp_reason TEXT;
`;

const ENSURE_ENGLISH_DDL_AND_BACKFILL_SQL = `
ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS name_en TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT,
  ADD COLUMN IF NOT EXISTS address_en TEXT;

ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS name_en TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT;

ALTER TABLE menu_items
  ADD COLUMN IF NOT EXISTS name_en TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT;

ALTER TABLE menu_options
  ADD COLUMN IF NOT EXISTS name_en TEXT;

ALTER TABLE menu_option_values
  ADD COLUMN IF NOT EXISTS name_en TEXT;

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS item_name_en_snapshot TEXT;

ALTER TABLE order_item_options
  ADD COLUMN IF NOT EXISTS option_name_en_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS value_name_en_snapshot TEXT;

UPDATE restaurants
SET
  name_en = COALESCE(name_en, 'Baan Rao Kanom Jeen'),
  description_en = COALESCE(
    description_en,
    'Fresh handmade rice noodles made daily with authentic Northern & Thai curries, served with pesticide-free fresh vegetables.'
  ),
  address_en = COALESCE(
    address_en,
    '123 Nimmanhaemin Rd, Suthep, Mueang, Chiang Mai'
  )
WHERE slug = 'khnomjeen-banrao';

UPDATE categories
SET
  name_en = COALESCE(name_en, CASE name
    WHEN 'ขนมจีน' THEN 'Kanom Jeen (Thai Rice Noodles)'
    WHEN 'เพิ่มเติม / Add-ons' THEN 'Add-ons & Sides'
    WHEN 'เครื่องดื่ม' THEN 'Drinks'
    ELSE name_en
  END),
  description_en = COALESCE(description_en, CASE name
    WHEN 'ขนมจีน' THEN 'Fresh rice noodles with authentic Thai curries — customize your protein and spice level'
    WHEN 'เพิ่มเติม / Add-ons' THEN 'Extra meats, fresh vegetables, crispy pork rinds, boiled eggs, and extra noodles'
    WHEN 'เครื่องดื่ม' THEN 'Refreshing iced drinks to cool down the spice'
    ELSE description_en
  END)
WHERE name IN ('ขนมจีน', 'เพิ่มเติม / Add-ons', 'เครื่องดื่ม');

UPDATE menu_items
SET
  name_en = COALESCE(name_en, CASE name
    WHEN 'ขนมจีนน้ำเงี้ยว' THEN 'Kanom Jeen Nam Ngiao (Northern Thai Pork & Tomato Noodle Soup)'
    WHEN 'ขนมจีนแกงเขียวหวาน' THEN 'Kanom Jeen Green Curry'
    WHEN 'ขนมจีนน้ำยากะทิ' THEN 'Kanom Jeen Coconut Fish Curry (Nam Ya Kati)'
    WHEN 'ขนมจีนน้ำยาป่า' THEN 'Kanom Jeen Spicy Jungle Fish Curry (Nam Ya Pa)'
    WHEN 'เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น' THEN 'Extra Meat / Braised Chicken Feet'
    WHEN 'ชุดผักสดและผักดองเพิ่ม' THEN 'Extra Fresh Herbs & Pickled Mustard Greens'
    WHEN 'แคบหมูและไข่ต้ม' THEN 'Crispy Pork Rinds & Soft-Boiled Egg'
    WHEN 'ขนมจีนเส้นสดเพิ่ม' THEN 'Extra Fresh Rice Noodles'
    WHEN 'ชาไทยโบราณ' THEN 'Traditional Thai Iced Tea'
    WHEN 'น้ำเก๊กฮวยเย็น' THEN 'Iced Chrysanthemum Tea'
    ELSE name_en
  END),
  description_en = COALESCE(description_en, CASE name
    WHEN 'ขนมจีนน้ำเงี้ยว' THEN 'Authentic Chiang Mai recipe simmered with red cotton tree flowers and fermented soybean, served with tender pork blood jelly and fresh herbs'
    WHEN 'ขนมจีนแกงเขียวหวาน' THEN 'Freshly pounded green curry paste fragrant with sweet basil and rich coconut milk, served with Thai eggplant and chili'
    WHEN 'ขนมจีนน้ำยากะทิ' THEN 'Rich coconut curry with fluffy snakehead fish, aromatic fingerroot and Thai herbs poured over soft fermented rice noodles'
    WHEN 'ขนมจีนน้ำยาป่า' THEN 'Bold, spicy clear herb curry with aromatic fermented fish sauce and fingerroot (no coconut milk), paired with crisp fresh vegetables'
    WHEN 'เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น' THEN 'Served in a separate side bowl to add to your favorite dish'
    WHEN 'ชุดผักสดและผักดองเพิ่ม' THEN 'Bean sprouts, lemon basil, yardlong beans, shredded cabbage, and pickled mustard greens'
    WHEN 'แคบหมูและไข่ต้ม' THEN 'Freshly fried lean crispy pork rinds paired with 1 soft-boiled egg'
    WHEN 'ขนมจีนเส้นสดเพิ่ม' THEN '2 portions of bite-sized fresh rice noodles served on a separate plate'
    WHEN 'ชาไทยโบราณ' THEN 'Freshly brewed rich Thai tea, fragrant, creamy, and perfectly balanced'
    WHEN 'น้ำเก๊กฮวยเย็น' THEN 'Freshly brewed lightly sweetened chrysanthemum tea, refreshing and great for cooling down spice'
    ELSE description_en
  END)
WHERE name IN (
  'ขนมจีนน้ำเงี้ยว',
  'ขนมจีนแกงเขียวหวาน',
  'ขนมจีนน้ำยากะทิ',
  'ขนมจีนน้ำยาป่า',
  'เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น',
  'ชุดผักสดและผักดองเพิ่ม',
  'แคบหมูและไข่ต้ม',
  'ขนมจีนเส้นสดเพิ่ม',
  'ชาไทยโบราณ',
  'น้ำเก๊กฮวยเย็น'
);

UPDATE menu_options
SET name_en = COALESCE(name_en, CASE name
  WHEN 'เลือกเนื้อสัตว์' THEN 'Choose Protein'
  WHEN 'เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก' THEN 'Choose Protein / Main Topping'
  WHEN 'เลือกชนิดเนื้อสัตว์เพิ่ม' THEN 'Choose Extra Meat'
  WHEN 'ระดับความเผ็ด' THEN 'Spice Level'
  WHEN 'เครื่องเคียง / เพิ่มเติม' THEN 'Side Dishes / Add-ons'
  WHEN 'ระดับความหวาน' THEN 'Sweetness Level'
  ELSE name_en
END)
WHERE name IN (
  'เลือกเนื้อสัตว์',
  'เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก',
  'เลือกชนิดเนื้อสัตว์เพิ่ม',
  'ระดับความเผ็ด',
  'เครื่องเคียง / เพิ่มเติม',
  'ระดับความหวาน'
);

UPDATE menu_option_values
SET name_en = COALESCE(name_en, CASE name
  WHEN 'หมูสับ + ซี่โครงหมูอ่อน' THEN 'Minced Pork & Soft Pork Ribs'
  WHEN 'เนื้อน่องลายตุ๋น' THEN 'Braised Beef Shank'
  WHEN 'ไก่สับ + เลือดไก่' THEN 'Minced Chicken & Chicken Blood Jelly'
  WHEN 'พิเศษรวมมิตรหมูและซี่โครง' THEN 'Special Pork & Ribs Combo'
  WHEN 'ไก่เนื้อนุ่ม' THEN 'Tender Chicken'
  WHEN 'หมูนุ่ม' THEN 'Tender Pork'
  WHEN 'ลูกชิ้นปลากรายแท้' THEN 'Authentic Clown Knifefish Balls'
  WHEN 'เนื้อน่องลาย' THEN 'Beef Shank'
  WHEN 'เนื้อปลาช่อนล้วน' THEN 'Pure Snakehead Fish'
  WHEN 'ปลาช่อน + ลูกชิ้นปลา' THEN 'Snakehead Fish & Fish Balls'
  WHEN 'ปลาช่อน + ตีนไก่ตุ๋น' THEN 'Snakehead Fish & Braised Chicken Feet'
  WHEN 'เนื้อปลาดุก + ลูกชิ้นปลา' THEN 'Catfish & Fish Balls'
  WHEN 'ตีนไก่ตุ๋นเปื่อย' THEN 'Tender Braised Chicken Feet'
  WHEN 'เนื้อปลา + ตีนไก่พิเศษ' THEN 'Special Fish & Chicken Feet'
  WHEN 'ตีนไก่ตุ๋น (4 ชิ้น)' THEN 'Braised Chicken Feet (4 pcs)'
  WHEN 'ซี่โครงหมูอ่อนตุ๋น' THEN 'Braised Soft Pork Ribs'
  WHEN 'ลูกชิ้นปลากรายลวก' THEN 'Boiled Clown Knifefish Balls'
  WHEN 'ไม่เผ็ด' THEN 'Not Spicy'
  WHEN 'เผ็ดน้อย' THEN 'Mild'
  WHEN 'เผ็ดกลาง' THEN 'Medium Spicy'
  WHEN 'เผ็ดมาก' THEN 'Very Spicy'
  WHEN 'เพิ่มเส้นขนมจีน' THEN 'Extra Rice Noodles'
  WHEN 'ไข่ต้มยางมะตูม' THEN 'Soft-Boiled Egg'
  WHEN 'แคบหมูกรอบ' THEN 'Crispy Pork Rinds'
  WHEN 'ชุดผักสดและผักดองเพิ่ม' THEN 'Extra Fresh & Pickled Vegetables'
  WHEN 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)' THEN 'Braised Chicken Feet (3 pcs)'
  WHEN 'หวานปกติ (100%)' THEN 'Normal Sweet (100%)'
  WHEN 'หวานน้อย (50%)' THEN 'Less Sweet (50%)'
  WHEN 'ไม่หวาน (0%)' THEN 'Unsweetened (0%)'
  ELSE name_en
END)
WHERE name IN (
  'หมูสับ + ซี่โครงหมูอ่อน',
  'เนื้อน่องลายตุ๋น',
  'ไก่สับ + เลือดไก่',
  'พิเศษรวมมิตรหมูและซี่โครง',
  'ไก่เนื้อนุ่ม',
  'หมูนุ่ม',
  'ลูกชิ้นปลากรายแท้',
  'เนื้อน่องลาย',
  'เนื้อปลาช่อนล้วน',
  'ปลาช่อน + ลูกชิ้นปลา',
  'ปลาช่อน + ตีนไก่ตุ๋น',
  'เนื้อปลาดุก + ลูกชิ้นปลา',
  'ตีนไก่ตุ๋นเปื่อย',
  'เนื้อปลา + ตีนไก่พิเศษ',
  'ตีนไก่ตุ๋น (4 ชิ้น)',
  'ซี่โครงหมูอ่อนตุ๋น',
  'ลูกชิ้นปลากรายลวก',
  'ไม่เผ็ด',
  'เผ็ดน้อย',
  'เผ็ดกลาง',
  'เผ็ดมาก',
  'เพิ่มเส้นขนมจีน',
  'ไข่ต้มยางมะตูม',
  'แคบหมูกรอบ',
  'ชุดผักสดและผักดองเพิ่ม',
  'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)',
  'หวานปกติ (100%)',
  'หวานน้อย (50%)',
  'ไม่หวาน (0%)'
);
`;

async function runEnsure(): Promise<boolean> {
  const check = await pool.query<{
    en_cnt: number;
    adj_cnt: number;
    size_ready: boolean;
  }>(CHECK_COLUMNS_SQL);
  const enReady = (check.rows[0]?.en_cnt ?? 0) >= 12;
  const adjReady = (check.rows[0]?.adj_cnt ?? 0) >= 6;
  const sizeReady = Boolean(check.rows[0]?.size_ready);
  if (enReady && adjReady && sizeReady) {
    return true;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('qr_restaurant_ensure_0002_en_schema'))",
    );

    const migTbl = await client.query<{ tbl: string | null }>(
      "SELECT to_regclass('public._schema_migrations')::text AS tbl",
    );
    const hasMigTable = Boolean(migTbl.rows[0]?.tbl);

    if (!enReady) {
      await client.query(ENSURE_ENGLISH_DDL_AND_BACKFILL_SQL);
      if (hasMigTable) {
        await client.query(
          "INSERT INTO _schema_migrations (filename) VALUES ('0002_english_translations.sql') ON CONFLICT (filename) DO NOTHING",
        );
      }
    }

    if (!adjReady) {
      await client.query(ENSURE_ORDER_ADJUSTMENTS_DDL_SQL);
      if (hasMigTable) {
        await client.query(
          "INSERT INTO _schema_migrations (filename) VALUES ('0003_order_adjustments.sql') ON CONFLICT (filename) DO NOTHING",
        );
      }
    }

    if (!sizeReady) {
      await client.query(ENSURE_OPTION_TYPE_SIZE_DDL_SQL);
      if (hasMigTable) {
        await client.query(
          "INSERT INTO _schema_migrations (filename) VALUES ('0004_option_type_size.sql') ON CONFLICT (filename) DO NOTHING",
        );
      }
    }

    await client.query("COMMIT");
    return true;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureEnglishTranslationSchema(): Promise<boolean> {
  if (ensured) return true;

  if (!inFlight) {
    inFlight = runEnsure()
      .then((ok) => {
        if (ok) ensured = true;
        return ok;
      })
      .finally(() => {
        inFlight = null;
      });
  }

  return inFlight;
}
