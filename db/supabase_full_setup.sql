-- ============================================================================
-- QR Restaurant Menu & Ordering System — Full Supabase SQL Setup & Seed Script
-- Safe to run multiple times (idempotent) in Supabase SQL Editor
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. restaurants
CREATE TABLE IF NOT EXISTS restaurants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_en TEXT,
  description TEXT,
  description_en TEXT,
  logo_url TEXT,
  phone TEXT,
  address TEXT,
  address_en TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'manager', 'staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_restaurant ON users(restaurant_id);

-- 3. categories
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_en TEXT,
  description TEXT,
  description_en TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_categories_restaurant_sort
  ON categories(restaurant_id, sort_order);

-- 4. menu_items
CREATE TABLE IF NOT EXISTS menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  name_en TEXT,
  description TEXT,
  description_en TEXT,
  image_url TEXT,
  base_price NUMERIC(10, 2) NOT NULL CHECK (base_price >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_lookup
  ON menu_items(restaurant_id, category_id, is_available, sort_order);

-- 5. menu_options
CREATE TABLE IF NOT EXISTS menu_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_en TEXT,
  option_type TEXT NOT NULL DEFAULT 'custom' CHECK (option_type IN ('protein', 'spice', 'addon', 'custom')),
  selection_type TEXT NOT NULL DEFAULT 'single' CHECK (selection_type IN ('single', 'multiple')),
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  min_select INTEGER NOT NULL DEFAULT 0,
  max_select INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_menu_options_bounds CHECK (min_select >= 0 AND max_select >= 1)
);

CREATE INDEX IF NOT EXISTS idx_menu_options_item_sort
  ON menu_options(menu_item_id, sort_order);

-- 6. menu_option_values
CREATE TABLE IF NOT EXISTS menu_option_values (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  option_id UUID NOT NULL REFERENCES menu_options(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_en TEXT,
  price_delta NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (price_delta >= 0),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_option_values_option_sort
  ON menu_option_values(option_id, sort_order);

-- 7. orders
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  order_date DATE NOT NULL,
  public_token TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  table_number TEXT,
  customer_name TEXT,
  customer_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled')),
  subtotal_amount NUMERIC(10, 2) NOT NULL CHECK (subtotal_amount >= 0),
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  line_notify_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (line_notify_status IN ('pending', 'sent', 'failed', 'skipped')),
  line_notify_error TEXT,
  line_notify_attempts INTEGER NOT NULL DEFAULT 0,
  line_notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_orders_restaurant_date_number UNIQUE (restaurant_id, order_date, order_number)
);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created
  ON orders(restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status_created
  ON orders(restaurant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_date
  ON orders(restaurant_id, order_date);

-- 8. order_items (Immutable snapshots)
CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
  item_name_snapshot TEXT NOT NULL,
  item_name_en_snapshot TEXT,
  base_price_snapshot NUMERIC(10, 2) NOT NULL,
  options_total_snapshot NUMERIC(10, 2) NOT NULL,
  unit_price_snapshot NUMERIC(10, 2) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total NUMERIC(10, 2) NOT NULL CHECK (line_total >= 0),
  special_instructions TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

-- 9. order_item_options (Immutable snapshots)
CREATE TABLE IF NOT EXISTS order_item_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id UUID NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  option_id UUID REFERENCES menu_options(id) ON DELETE SET NULL,
  option_value_id UUID REFERENCES menu_option_values(id) ON DELETE SET NULL,
  option_name_snapshot TEXT NOT NULL,
  option_name_en_snapshot TEXT,
  option_type_snapshot TEXT NOT NULL,
  value_name_snapshot TEXT NOT NULL,
  value_name_en_snapshot TEXT,
  price_delta_snapshot NUMERIC(10, 2) NOT NULL CHECK (price_delta_snapshot >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_item_options_item ON order_item_options(order_item_id);

-- 10. restaurant_settings
CREATE TABLE IF NOT EXISTS restaurant_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL UNIQUE REFERENCES restaurants(id) ON DELETE CASCADE,
  line_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  line_target_id TEXT,
  line_channel_access_token_encrypted TEXT,
  tts_enabled_default BOOLEAN NOT NULL DEFAULT TRUE,
  currency_symbol TEXT NOT NULL DEFAULT '฿',
  qr_base_url TEXT,
  default_tables_count INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure additive English translation columns exist on previously created tables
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

-- Track schema migration compatibility with Drizzle/CLI runner
CREATE TABLE IF NOT EXISTS _schema_migrations (
  filename TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO _schema_migrations (filename)
VALUES
  ('0001_initial_schema.sql'),
  ('0002_english_translations.sql')
ON CONFLICT (filename) DO NOTHING;

-- ============================================================================
-- Initial Seed Data (Restaurant, Settings, Admin/Staff Accounts, Menu & Options)
-- ============================================================================
DO $$
DECLARE
  v_restaurant_id UUID;
  v_cat_noodles UUID;
  v_cat_addons UUID;
  v_cat_drinks UUID;
  v_item_id UUID;
  v_option_id UUID;
BEGIN
  -- 1. Restaurant
  SELECT id INTO v_restaurant_id
  FROM restaurants
  WHERE slug = 'khnomjeen-banrao';

  IF v_restaurant_id IS NULL THEN
    INSERT INTO restaurants (slug, name, name_en, description, description_en, phone, address, address_en, is_active)
    VALUES (
      'khnomjeen-banrao',
      'ร้านขนมจีนบ้านเรา',
      'Baan Rao Kanom Jeen',
      'ขนมจีนเส้นสดทำใหม่ทุกวัน น้ำแกงสูตรต้นตำรับเข้มข้น เสิร์ฟพร้อมผักสดปลอดสาร',
      'Fresh handmade rice noodles made daily with authentic Northern & Thai curries, served with pesticide-free fresh vegetables.',
      '081-234-5678',
      '123 ถนนนิมมานเหมินท์ ต.สุเทพ อ.เมือง จ.เชียงใหม่',
      '123 Nimmanhaemin Rd, Suthep, Mueang, Chiang Mai',
      TRUE
    )
    RETURNING id INTO v_restaurant_id;
  END IF;

  -- 2. Restaurant Settings
  INSERT INTO restaurant_settings (
    restaurant_id,
    line_enabled,
    tts_enabled_default,
    currency_symbol,
    qr_base_url,
    default_tables_count
  )
  VALUES (
    v_restaurant_id,
    FALSE,
    TRUE,
    '฿',
    'http://localhost:3000',
    10
  )
  ON CONFLICT (restaurant_id) DO NOTHING;

  -- 3. Default Users (owner@banrao.th / Admin1234!, staff@banrao.th / Staff1234!)
  INSERT INTO users (restaurant_id, email, password_hash, name, role, is_active)
  VALUES (
    v_restaurant_id,
    'owner@banrao.th',
    '$2b$10$DorYe25cLubxtiAkQxkdZu4DMfkPG0.LXe2Pu0HWkLe/5jVrVcGBa',
    'เจ้าของร้าน (Admin)',
    'owner',
    TRUE
  )
  ON CONFLICT (email) DO NOTHING;

  INSERT INTO users (restaurant_id, email, password_hash, name, role, is_active)
  VALUES (
    v_restaurant_id,
    'staff@banrao.th',
    '$2b$10$rd0JZiD29ozDFpijrY/rieB7vHW5SqHlcXlf8spxMDihiypHSn5Na',
    'พนักงานครัว',
    'staff',
    TRUE
  )
  ON CONFLICT (email) DO NOTHING;

  -- 4. Categories
  SELECT id INTO v_cat_noodles
  FROM categories
  WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีน';

  IF v_cat_noodles IS NULL THEN
    INSERT INTO categories (restaurant_id, name, name_en, description, description_en, sort_order, is_active)
    VALUES (
      v_restaurant_id,
      'ขนมจีน',
      'Kanom Jeen (Thai Rice Noodles)',
      'ขนมจีนเส้นสดพร้อมน้ำแกงสูตรต้นตำรับ ปรับแต่งเนื้อสัตว์และความเผ็ดได้',
      'Fresh rice noodles with authentic Thai curries — customize your protein and spice level',
      1,
      TRUE
    )
    RETURNING id INTO v_cat_noodles;
  END IF;

  SELECT id INTO v_cat_addons
  FROM categories
  WHERE restaurant_id = v_restaurant_id AND name = 'เพิ่มเติม / Add-ons';

  IF v_cat_addons IS NULL THEN
    INSERT INTO categories (restaurant_id, name, name_en, description, description_en, sort_order, is_active)
    VALUES (
      v_restaurant_id,
      'เพิ่มเติม / Add-ons',
      'Add-ons & Sides',
      'เพิ่มเนื้อสัตว์ ผักสด แคบหมู ไข่ต้ม และเส้นขนมจีน',
      'Extra meats, fresh vegetables, crispy pork rinds, boiled eggs, and extra noodles',
      2,
      TRUE
    )
    RETURNING id INTO v_cat_addons;
  END IF;

  SELECT id INTO v_cat_drinks
  FROM categories
  WHERE restaurant_id = v_restaurant_id AND name = 'เครื่องดื่ม';

  IF v_cat_drinks IS NULL THEN
    INSERT INTO categories (restaurant_id, name, name_en, description, description_en, sort_order, is_active)
    VALUES (
      v_restaurant_id,
      'เครื่องดื่ม',
      'Drinks',
      'เครื่องดื่มเย็นชื่นใจ ดับความเผ็ดร้อน',
      'Refreshing iced drinks to cool down the spice',
      3,
      TRUE
    )
    RETURNING id INTO v_cat_drinks;
  END IF;

  -- 5. Menu Items & Option Groups

  -- Menu item: ขนมจีนน้ำเงี้ยว
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีนน้ำเงี้ยว'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_noodles,
      'ขนมจีนน้ำเงี้ยว',
      'Kanom Jeen Nam Ngiao (Northern Thai Pork & Tomato Noodle Soup)',
      'น้ำเงี้ยวสูตรต้นตำรับเชียงใหม่ เคี่ยวกับดอกงิ้วและถั่วเน่าแผ่น เสิร์ฟพร้อมเลือดหมูนุ่มและผักสด',
      'Authentic Chiang Mai recipe simmered with red cotton tree flowers and fermented soybean, served with tender pork blood jelly and fresh herbs',
      '/images/menu/nam-ngiao.jpg',
      60.00,
      TRUE,
      1
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกเนื้อสัตว์', 'Choose Protein', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'หมูสับ + ซี่โครงหมูอ่อน', 'Minced Pork & Soft Pork Ribs', 0.00, true, TRUE, 1),
        (v_option_id, 'เนื้อน่องลายตุ๋น', 'Braised Beef Shank', 25.00, false, TRUE, 2),
        (v_option_id, 'ไก่สับ + เลือดไก่', 'Minced Chicken & Chicken Blood Jelly', 0.00, false, TRUE, 3),
        (v_option_id, 'พิเศษรวมมิตรหมูและซี่โครง', 'Special Pork & Ribs Combo', 20.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความเผ็ด', 'Spice Level', 'spice', 'single', true, 1, 1, 2)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไม่เผ็ด', 'Not Spicy', 0.00, false, TRUE, 1),
        (v_option_id, 'เผ็ดน้อย', 'Mild', 0.00, false, TRUE, 2),
        (v_option_id, 'เผ็ดกลาง', 'Medium Spicy', 0.00, true, TRUE, 3),
        (v_option_id, 'เผ็ดมาก', 'Very Spicy', 0.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เครื่องเคียง / เพิ่มเติม', 'Side Dishes / Add-ons', 'addon', 'multiple', false, 0, 5, 3)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เพิ่มเส้นขนมจีน', 'Extra Rice Noodles', 15.00, false, TRUE, 1),
        (v_option_id, 'ไข่ต้มยางมะตูม', 'Soft-Boiled Egg', 15.00, false, TRUE, 2),
        (v_option_id, 'แคบหมูกรอบ', 'Crispy Pork Rinds', 20.00, false, TRUE, 3),
        (v_option_id, 'ชุดผักสดและผักดองเพิ่ม', 'Extra Fresh & Pickled Vegetables', 15.00, false, TRUE, 4),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)', 'Braised Chicken Feet (3 pcs)', 25.00, false, TRUE, 5);
  END IF;

  -- Menu item: ขนมจีนแกงเขียวหวาน
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีนแกงเขียวหวาน'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_noodles,
      'ขนมจีนแกงเขียวหวาน',
      'Kanom Jeen Green Curry',
      'พริกแกงเขียวหวานโขลกสด หอมใบโหระพาและกะทิคั้นสด เข้มข้นกลมกล่อม เสิร์ฟพร้อมมะเขือเปราะและพริกชี้ฟ้า',
      'Freshly pounded green curry paste fragrant with sweet basil and rich coconut milk, served with Thai eggplant and chili',
      '/images/menu/green-curry.jpg',
      65.00,
      TRUE,
      2
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกเนื้อสัตว์', 'Choose Protein', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไก่เนื้อนุ่ม', 'Tender Chicken', 0.00, true, TRUE, 1),
        (v_option_id, 'หมูนุ่ม', 'Tender Pork', 5.00, false, TRUE, 2),
        (v_option_id, 'ลูกชิ้นปลากรายแท้', 'Authentic Clown Knifefish Balls', 15.00, false, TRUE, 3),
        (v_option_id, 'เนื้อน่องลาย', 'Beef Shank', 25.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความเผ็ด', 'Spice Level', 'spice', 'single', true, 1, 1, 2)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไม่เผ็ด', 'Not Spicy', 0.00, false, TRUE, 1),
        (v_option_id, 'เผ็ดน้อย', 'Mild', 0.00, false, TRUE, 2),
        (v_option_id, 'เผ็ดกลาง', 'Medium Spicy', 0.00, true, TRUE, 3),
        (v_option_id, 'เผ็ดมาก', 'Very Spicy', 0.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เครื่องเคียง / เพิ่มเติม', 'Side Dishes / Add-ons', 'addon', 'multiple', false, 0, 5, 3)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เพิ่มเส้นขนมจีน', 'Extra Rice Noodles', 15.00, false, TRUE, 1),
        (v_option_id, 'ไข่ต้มยางมะตูม', 'Soft-Boiled Egg', 15.00, false, TRUE, 2),
        (v_option_id, 'แคบหมูกรอบ', 'Crispy Pork Rinds', 20.00, false, TRUE, 3),
        (v_option_id, 'ชุดผักสดและผักดองเพิ่ม', 'Extra Fresh & Pickled Vegetables', 15.00, false, TRUE, 4),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)', 'Braised Chicken Feet (3 pcs)', 25.00, false, TRUE, 5);
  END IF;

  -- Menu item: ขนมจีนน้ำยากะทิ
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีนน้ำยากะทิ'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_noodles,
      'ขนมจีนน้ำยากะทิ',
      'Kanom Jeen Coconut Fish Curry (Nam Ya Kati)',
      'น้ำยากะทิปลาช่อนนาเนื้อฟู หอมกระชายและสมุนไพรไทย ราดบนเส้นขนมจีนแป้งหมักนุ่มเหนียว',
      'Rich coconut curry with fluffy snakehead fish, aromatic fingerroot and Thai herbs poured over soft fermented rice noodles',
      '/images/menu/nam-ya-kati.jpg',
      60.00,
      TRUE,
      3
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก', 'Choose Protein / Main Topping', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เนื้อปลาช่อนล้วน', 'Pure Snakehead Fish', 0.00, true, TRUE, 1),
        (v_option_id, 'ปลาช่อน + ลูกชิ้นปลา', 'Snakehead Fish & Fish Balls', 15.00, false, TRUE, 2),
        (v_option_id, 'ปลาช่อน + ตีนไก่ตุ๋น', 'Snakehead Fish & Braised Chicken Feet', 20.00, false, TRUE, 3);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความเผ็ด', 'Spice Level', 'spice', 'single', true, 1, 1, 2)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไม่เผ็ด', 'Not Spicy', 0.00, false, TRUE, 1),
        (v_option_id, 'เผ็ดน้อย', 'Mild', 0.00, false, TRUE, 2),
        (v_option_id, 'เผ็ดกลาง', 'Medium Spicy', 0.00, true, TRUE, 3),
        (v_option_id, 'เผ็ดมาก', 'Very Spicy', 0.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เครื่องเคียง / เพิ่มเติม', 'Side Dishes / Add-ons', 'addon', 'multiple', false, 0, 5, 3)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เพิ่มเส้นขนมจีน', 'Extra Rice Noodles', 15.00, false, TRUE, 1),
        (v_option_id, 'ไข่ต้มยางมะตูม', 'Soft-Boiled Egg', 15.00, false, TRUE, 2),
        (v_option_id, 'แคบหมูกรอบ', 'Crispy Pork Rinds', 20.00, false, TRUE, 3),
        (v_option_id, 'ชุดผักสดและผักดองเพิ่ม', 'Extra Fresh & Pickled Vegetables', 15.00, false, TRUE, 4),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)', 'Braised Chicken Feet (3 pcs)', 25.00, false, TRUE, 5);
  END IF;

  -- Menu item: ขนมจีนน้ำยาป่า
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีนน้ำยาป่า'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_noodles,
      'ขนมจีนน้ำยาป่า',
      'Kanom Jeen Spicy Jungle Fish Curry (Nam Ya Pa)',
      'น้ำยาป่าแซ่บถึงใจ หอมปลาร้าต้มสุกสะอาดและกระชายตำละเอียด ไร้กะทิ ทานคู่ผักสดกรอบ',
      'Bold, spicy clear herb curry with aromatic fermented fish sauce and fingerroot (no coconut milk), paired with crisp fresh vegetables',
      '/images/menu/nam-ya-pa.jpg',
      60.00,
      TRUE,
      4
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก', 'Choose Protein / Main Topping', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เนื้อปลาดุก + ลูกชิ้นปลา', 'Catfish & Fish Balls', 0.00, true, TRUE, 1),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย', 'Tender Braised Chicken Feet', 15.00, false, TRUE, 2),
        (v_option_id, 'เนื้อปลา + ตีนไก่พิเศษ', 'Special Fish & Chicken Feet', 25.00, false, TRUE, 3);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความเผ็ด', 'Spice Level', 'spice', 'single', true, 1, 1, 2)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไม่เผ็ด', 'Not Spicy', 0.00, false, TRUE, 1),
        (v_option_id, 'เผ็ดน้อย', 'Mild', 0.00, false, TRUE, 2),
        (v_option_id, 'เผ็ดกลาง', 'Medium Spicy', 0.00, true, TRUE, 3),
        (v_option_id, 'เผ็ดมาก', 'Very Spicy', 0.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เครื่องเคียง / เพิ่มเติม', 'Side Dishes / Add-ons', 'addon', 'multiple', false, 0, 5, 3)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เพิ่มเส้นขนมจีน', 'Extra Rice Noodles', 15.00, false, TRUE, 1),
        (v_option_id, 'ไข่ต้มยางมะตูม', 'Soft-Boiled Egg', 15.00, false, TRUE, 2),
        (v_option_id, 'แคบหมูกรอบ', 'Crispy Pork Rinds', 20.00, false, TRUE, 3),
        (v_option_id, 'ชุดผักสดและผักดองเพิ่ม', 'Extra Fresh & Pickled Vegetables', 15.00, false, TRUE, 4),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)', 'Braised Chicken Feet (3 pcs)', 25.00, false, TRUE, 5);
  END IF;

  -- Menu item: เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_addons,
      'เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น',
      'Extra Meat / Braised Chicken Feet',
      'ตักแยกถ้วยสำหรับเติมความอร่อยในชามโปรด เลือกได้ตามต้องการ',
      'Served in a separate side bowl to add to your favorite dish',
      '/images/menu/addons-set.jpg',
      30.00,
      TRUE,
      1
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกชนิดเนื้อสัตว์เพิ่ม', 'Choose Extra Meat', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ตีนไก่ตุ๋น (4 ชิ้น)', 'Braised Chicken Feet (4 pcs)', 0.00, true, TRUE, 1),
        (v_option_id, 'ซี่โครงหมูอ่อนตุ๋น', 'Braised Soft Pork Ribs', 10.00, false, TRUE, 2),
        (v_option_id, 'ลูกชิ้นปลากรายลวก', 'Boiled Clown Knifefish Balls', 5.00, false, TRUE, 3),
        (v_option_id, 'เนื้อน่องลายตุ๋น', 'Braised Beef Shank', 20.00, false, TRUE, 4);
  END IF;

  -- Menu item: ชุดผักสดและผักดองเพิ่ม
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ชุดผักสดและผักดองเพิ่ม'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_addons,
      'ชุดผักสดและผักดองเพิ่ม',
      'Extra Fresh Herbs & Pickled Mustard Greens',
      'ถั่วงอก ใบแมงลัก ถั่วฝักยาว กะหล่ำปลีซอย และผักกาดดองล้างสะอาด',
      'Bean sprouts, lemon basil, yardlong beans, shredded cabbage, and pickled mustard greens',
      '/images/menu/addons-set.jpg',
      15.00,
      TRUE,
      2
    )
    RETURNING id INTO v_item_id;
  END IF;

  -- Menu item: แคบหมูและไข่ต้ม
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'แคบหมูและไข่ต้ม'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_addons,
      'แคบหมูและไข่ต้ม',
      'Crispy Pork Rinds & Soft-Boiled Egg',
      'แคบหมูไร้มันทอดกรอบใหม่ๆ คู่ไข่ต้มยางมะตูม 1 ฟอง',
      'Freshly fried lean crispy pork rinds paired with 1 soft-boiled egg',
      '/images/menu/addons-set.jpg',
      25.00,
      TRUE,
      3
    )
    RETURNING id INTO v_item_id;
  END IF;

  -- Menu item: ขนมจีนเส้นสดเพิ่ม
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีนเส้นสดเพิ่ม'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_addons,
      'ขนมจีนเส้นสดเพิ่ม',
      'Extra Fresh Rice Noodles',
      'เส้นขนมจีนจับพอดีคำ 2 จับ เสิร์ฟในจานแยก',
      '2 portions of bite-sized fresh rice noodles served on a separate plate',
      '/images/menu/addons-set.jpg',
      15.00,
      TRUE,
      4
    )
    RETURNING id INTO v_item_id;
  END IF;

  -- Menu item: ชาไทยโบราณ
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ชาไทยโบราณ'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_drinks,
      'ชาไทยโบราณ',
      'Traditional Thai Iced Tea',
      'ชาไทยชงสดเข้มข้น หอมกลิ่นใบชาแท้ หวานมันกลมกล่อม',
      'Freshly brewed rich Thai tea, fragrant, creamy, and perfectly balanced',
      '/images/menu/thai-tea.jpg',
      35.00,
      TRUE,
      1
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, name_en, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความหวาน', 'Sweetness Level', 'custom', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, name_en, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'หวานปกติ (100%)', 'Normal Sweet (100%)', 0.00, true, TRUE, 1),
        (v_option_id, 'หวานน้อย (50%)', 'Less Sweet (50%)', 0.00, false, TRUE, 2),
        (v_option_id, 'ไม่หวาน (0%)', 'Unsweetened (0%)', 0.00, false, TRUE, 3);
  END IF;

  -- Menu item: น้ำเก๊กฮวยเย็น
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'น้ำเก๊กฮวยเย็น'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, name_en, description, description_en, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_drinks,
      'น้ำเก๊กฮวยเย็น',
      'Iced Chrysanthemum Tea',
      'เก๊กฮวยดอกเหลืองต้มสด หวานอ่อนชื่นใจ ช่วยดับเผ็ดได้ดี',
      'Freshly brewed lightly sweetened chrysanthemum tea, refreshing and great for cooling down spice',
      '/images/menu/thai-tea.jpg',
      25.00,
      TRUE,
      2
    )
    RETURNING id INTO v_item_id;
  END IF;

  -- Idempotent English backfill for previously seeded records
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
  WHERE id = v_restaurant_id;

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
  WHERE restaurant_id = v_restaurant_id;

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
  WHERE restaurant_id = v_restaurant_id;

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
  WHERE restaurant_id = v_restaurant_id;

  UPDATE menu_option_values mov
  SET name_en = COALESCE(mov.name_en, CASE mov.name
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
    ELSE mov.name_en
  END)
  FROM menu_options mo
  WHERE mo.id = mov.option_id
    AND mo.restaurant_id = v_restaurant_id;

END $$;
