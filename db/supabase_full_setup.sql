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
  description TEXT,
  logo_url TEXT,
  phone TEXT,
  address TEXT,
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
  description TEXT,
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
  description TEXT,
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
  option_type_snapshot TEXT NOT NULL,
  value_name_snapshot TEXT NOT NULL,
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

-- Track schema migration compatibility with Drizzle/CLI runner
CREATE TABLE IF NOT EXISTS _schema_migrations (
  filename TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO _schema_migrations (filename)
VALUES ('0001_initial_schema.sql')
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
    INSERT INTO restaurants (slug, name, description, phone, address, is_active)
    VALUES (
      'khnomjeen-banrao',
      'ร้านขนมจีนบ้านเรา',
      'ขนมจีนเส้นสดทำใหม่ทุกวัน น้ำแกงสูตรต้นตำรับเข้มข้น เสิร์ฟพร้อมผักสดปลอดสาร',
      '081-234-5678',
      '123 ถนนนิมมานเหมินท์ ต.สุเทพ อ.เมือง จ.เชียงใหม่',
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
    INSERT INTO categories (restaurant_id, name, description, sort_order, is_active)
    VALUES (
      v_restaurant_id,
      'ขนมจีน',
      'ขนมจีนเส้นสดพร้อมน้ำแกงสูตรต้นตำรับ ปรับแต่งเนื้อสัตว์และความเผ็ดได้',
      1,
      TRUE
    )
    RETURNING id INTO v_cat_noodles;
  END IF;

  SELECT id INTO v_cat_addons
  FROM categories
  WHERE restaurant_id = v_restaurant_id AND name = 'เพิ่มเติม / Add-ons';

  IF v_cat_addons IS NULL THEN
    INSERT INTO categories (restaurant_id, name, description, sort_order, is_active)
    VALUES (
      v_restaurant_id,
      'เพิ่มเติม / Add-ons',
      'เพิ่มเนื้อสัตว์ ผักสด แคบหมู ไข่ต้ม และเส้นขนมจีน',
      2,
      TRUE
    )
    RETURNING id INTO v_cat_addons;
  END IF;

  SELECT id INTO v_cat_drinks
  FROM categories
  WHERE restaurant_id = v_restaurant_id AND name = 'เครื่องดื่ม';

  IF v_cat_drinks IS NULL THEN
    INSERT INTO categories (restaurant_id, name, description, sort_order, is_active)
    VALUES (
      v_restaurant_id,
      'เครื่องดื่ม',
      'เครื่องดื่มเย็นชื่นใจ ดับความเผ็ดร้อน',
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
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_noodles,
      'ขนมจีนน้ำเงี้ยว',
      'น้ำเงี้ยวสูตรต้นตำรับเชียงใหม่ เคี่ยวกับดอกงิ้วและถั่วเน่าแผ่น เสิร์ฟพร้อมเลือดหมูนุ่มและผักสด',
      '/images/menu/nam-ngiao.jpg',
      60.00,
      TRUE,
      1
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกเนื้อสัตว์', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'หมูสับ + ซี่โครงหมูอ่อน', 0.00, true, TRUE, 1),
        (v_option_id, 'เนื้อน่องลายตุ๋น', 25.00, false, TRUE, 2),
        (v_option_id, 'ไก่สับ + เลือดไก่', 0.00, false, TRUE, 3),
        (v_option_id, 'พิเศษรวมมิตรหมูและซี่โครง', 20.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความเผ็ด', 'spice', 'single', true, 1, 1, 2)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไม่เผ็ด', 0.00, false, TRUE, 1),
        (v_option_id, 'เผ็ดน้อย', 0.00, false, TRUE, 2),
        (v_option_id, 'เผ็ดกลาง', 0.00, true, TRUE, 3),
        (v_option_id, 'เผ็ดมาก', 0.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เครื่องเคียง / เพิ่มเติม', 'addon', 'multiple', false, 0, 5, 3)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เพิ่มเส้นขนมจีน', 15.00, false, TRUE, 1),
        (v_option_id, 'ไข่ต้มยางมะตูม', 15.00, false, TRUE, 2),
        (v_option_id, 'แคบหมูกรอบ', 20.00, false, TRUE, 3),
        (v_option_id, 'ชุดผักสดและผักดองเพิ่ม', 15.00, false, TRUE, 4),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)', 25.00, false, TRUE, 5);
  END IF;

  -- Menu item: ขนมจีนแกงเขียวหวาน
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีนแกงเขียวหวาน'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_noodles,
      'ขนมจีนแกงเขียวหวาน',
      'พริกแกงเขียวหวานโขลกสด หอมใบโหระพาและกะทิคั้นสด เข้มข้นกลมกล่อม เสิร์ฟพร้อมมะเขือเปราะและพริกชี้ฟ้า',
      '/images/menu/green-curry.jpg',
      65.00,
      TRUE,
      2
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกเนื้อสัตว์', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไก่เนื้อนุ่ม', 0.00, true, TRUE, 1),
        (v_option_id, 'หมูนุ่ม', 5.00, false, TRUE, 2),
        (v_option_id, 'ลูกชิ้นปลากรายแท้', 15.00, false, TRUE, 3),
        (v_option_id, 'เนื้อน่องลาย', 25.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความเผ็ด', 'spice', 'single', true, 1, 1, 2)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไม่เผ็ด', 0.00, false, TRUE, 1),
        (v_option_id, 'เผ็ดน้อย', 0.00, false, TRUE, 2),
        (v_option_id, 'เผ็ดกลาง', 0.00, true, TRUE, 3),
        (v_option_id, 'เผ็ดมาก', 0.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เครื่องเคียง / เพิ่มเติม', 'addon', 'multiple', false, 0, 5, 3)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เพิ่มเส้นขนมจีน', 15.00, false, TRUE, 1),
        (v_option_id, 'ไข่ต้มยางมะตูม', 15.00, false, TRUE, 2),
        (v_option_id, 'แคบหมูกรอบ', 20.00, false, TRUE, 3),
        (v_option_id, 'ชุดผักสดและผักดองเพิ่ม', 15.00, false, TRUE, 4),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)', 25.00, false, TRUE, 5);
  END IF;

  -- Menu item: ขนมจีนน้ำยากะทิ
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีนน้ำยากะทิ'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_noodles,
      'ขนมจีนน้ำยากะทิ',
      'น้ำยากะทิปลาช่อนนาเนื้อฟู หอมกระชายและสมุนไพรไทย ราดบนเส้นขนมจีนแป้งหมักนุ่มเหนียว',
      '/images/menu/nam-ya-kati.jpg',
      60.00,
      TRUE,
      3
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เนื้อปลาช่อนล้วน', 0.00, true, TRUE, 1),
        (v_option_id, 'ปลาช่อน + ลูกชิ้นปลา', 15.00, false, TRUE, 2),
        (v_option_id, 'ปลาช่อน + ตีนไก่ตุ๋น', 20.00, false, TRUE, 3);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความเผ็ด', 'spice', 'single', true, 1, 1, 2)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไม่เผ็ด', 0.00, false, TRUE, 1),
        (v_option_id, 'เผ็ดน้อย', 0.00, false, TRUE, 2),
        (v_option_id, 'เผ็ดกลาง', 0.00, true, TRUE, 3),
        (v_option_id, 'เผ็ดมาก', 0.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เครื่องเคียง / เพิ่มเติม', 'addon', 'multiple', false, 0, 5, 3)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เพิ่มเส้นขนมจีน', 15.00, false, TRUE, 1),
        (v_option_id, 'ไข่ต้มยางมะตูม', 15.00, false, TRUE, 2),
        (v_option_id, 'แคบหมูกรอบ', 20.00, false, TRUE, 3),
        (v_option_id, 'ชุดผักสดและผักดองเพิ่ม', 15.00, false, TRUE, 4),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)', 25.00, false, TRUE, 5);
  END IF;

  -- Menu item: ขนมจีนน้ำยาป่า
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ขนมจีนน้ำยาป่า'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_noodles,
      'ขนมจีนน้ำยาป่า',
      'น้ำยาป่าแซ่บถึงใจ หอมปลาร้าต้มสุกสะอาดและกระชายตำละเอียด ไร้กะทิ ทานคู่ผักสดกรอบ',
      '/images/menu/nam-ya-pa.jpg',
      60.00,
      TRUE,
      4
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เนื้อปลาดุก + ลูกชิ้นปลา', 0.00, true, TRUE, 1),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย', 15.00, false, TRUE, 2),
        (v_option_id, 'เนื้อปลา + ตีนไก่พิเศษ', 25.00, false, TRUE, 3);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความเผ็ด', 'spice', 'single', true, 1, 1, 2)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ไม่เผ็ด', 0.00, false, TRUE, 1),
        (v_option_id, 'เผ็ดน้อย', 0.00, false, TRUE, 2),
        (v_option_id, 'เผ็ดกลาง', 0.00, true, TRUE, 3),
        (v_option_id, 'เผ็ดมาก', 0.00, false, TRUE, 4);

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เครื่องเคียง / เพิ่มเติม', 'addon', 'multiple', false, 0, 5, 3)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'เพิ่มเส้นขนมจีน', 15.00, false, TRUE, 1),
        (v_option_id, 'ไข่ต้มยางมะตูม', 15.00, false, TRUE, 2),
        (v_option_id, 'แคบหมูกรอบ', 20.00, false, TRUE, 3),
        (v_option_id, 'ชุดผักสดและผักดองเพิ่ม', 15.00, false, TRUE, 4),
        (v_option_id, 'ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)', 25.00, false, TRUE, 5);
  END IF;

  -- Menu item: เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_addons,
      'เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น',
      'ตักแยกถ้วยสำหรับเติมความอร่อยในชามโปรด เลือกได้ตามต้องการ',
      '/images/menu/addons-set.jpg',
      30.00,
      TRUE,
      1
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'เลือกชนิดเนื้อสัตว์เพิ่ม', 'protein', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'ตีนไก่ตุ๋น (4 ชิ้น)', 0.00, true, TRUE, 1),
        (v_option_id, 'ซี่โครงหมูอ่อนตุ๋น', 10.00, false, TRUE, 2),
        (v_option_id, 'ลูกชิ้นปลากรายลวก', 5.00, false, TRUE, 3),
        (v_option_id, 'เนื้อน่องลายตุ๋น', 20.00, false, TRUE, 4);
  END IF;

  -- Menu item: ชุดผักสดและผักดองเพิ่ม
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'ชุดผักสดและผักดองเพิ่ม'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_addons,
      'ชุดผักสดและผักดองเพิ่ม',
      'ถั่วงอก ใบแมงลัก ถั่วฝักยาว กะหล่ำปลีซอย และผักกาดดองล้างสะอาด',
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
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_addons,
      'แคบหมูและไข่ต้ม',
      'แคบหมูไร้มันทอดกรอบใหม่ๆ คู่ไข่ต้มยางมะตูม 1 ฟอง',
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
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_addons,
      'ขนมจีนเส้นสดเพิ่ม',
      'เส้นขนมจีนจับพอดีคำ 2 จับ เสิร์ฟในจานแยก',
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
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_drinks,
      'ชาไทยโบราณ',
      'ชาไทยชงสดเข้มข้น หอมกลิ่นใบชาแท้ หวานมันกลมกล่อม',
      '/images/menu/thai-tea.jpg',
      35.00,
      TRUE,
      1
    )
    RETURNING id INTO v_item_id;

      INSERT INTO menu_options (restaurant_id, menu_item_id, name, option_type, selection_type, is_required, min_select, max_select, sort_order)
      VALUES (v_restaurant_id, v_item_id, 'ระดับความหวาน', 'custom', 'single', true, 1, 1, 1)
      RETURNING id INTO v_option_id;

      INSERT INTO menu_option_values (option_id, name, price_delta, is_default, is_available, sort_order)
      VALUES
        (v_option_id, 'หวานปกติ (100%)', 0.00, true, TRUE, 1),
        (v_option_id, 'หวานน้อย (50%)', 0.00, false, TRUE, 2),
        (v_option_id, 'ไม่หวาน (0%)', 0.00, false, TRUE, 3);
  END IF;

  -- Menu item: น้ำเก๊กฮวยเย็น
  IF NOT EXISTS (
    SELECT 1 FROM menu_items WHERE restaurant_id = v_restaurant_id AND name = 'น้ำเก๊กฮวยเย็น'
  ) THEN
    INSERT INTO menu_items (restaurant_id, category_id, name, description, image_url, base_price, is_available, sort_order)
    VALUES (
      v_restaurant_id,
      v_cat_drinks,
      'น้ำเก๊กฮวยเย็น',
      'เก๊กฮวยดอกเหลืองต้มสด หวานอ่อนชื่นใจ ช่วยดับเผ็ดได้ดี',
      '/images/menu/thai-tea.jpg',
      25.00,
      TRUE,
      2
    )
    RETURNING id INTO v_item_id;
  END IF;

END $$;
