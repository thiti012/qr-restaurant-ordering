# ระบบสั่งอาหารผ่าน QR Code (QR Restaurant Menu & Ordering System)

แอปพลิเคชันสั่งอาหารสำหรับร้านอาหารไทยแบบ Mobile-First พร้อมระบบปรับแต่งเมนู ตะกร้าสินค้า ติดตามสถานะออเดอร์ และแดชบอร์ดเจ้าของร้าน (Admin Dashboard) ที่รองรับ **LINE Messaging API** (กู้คืนได้เมื่อส่งล้มเหลว), **เสียงแจ้งเตือนภาษาไทย (Web Speech API TTS)** และ **ตัวสร้าง QR Code แยกตามโต๊ะ**

## สถาปัตยกรรมและเทคโนโลยีหลัก

- **Frontend & Backend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Database**: PostgreSQL 16 (รองรับทั้ง Local Docker PostgreSQL และ Supabase PostgreSQL) ผ่าน Drizzle ORM + `pg`
- **Authentication & RBAC**: HTTP-only JWT Cookie (`jose`) + `bcryptjs` + Next.js 16 `proxy.ts` แยกสิทธิ์ `owner`, `manager`, `staff`
- **Storage**: รองรับ **Supabase Storage** (`menu-images` bucket) พร้อม Local upload fallback (`/api/uploads/...`) สำหรับพัฒนาในเครื่อง
- **Integrations**: LINE Messaging API Push Message (เข้ารหัส Token ด้วย AES-256-GCM ก่อนเก็บลง DB), Web Speech API (`th-TH`), QR Code SVG/PNG (`qrcode`)
- **Hosting**: พร้อม Deploy บน Netlify (`netlify.toml`)

## โครงสร้างฐานข้อมูล (PostgreSQL 10 ตาราง)

1. `restaurants` — ข้อมูลร้านอาหาร (รองรับ Multi-restaurant ผ่าน `slug`)
2. `users` — ผู้ดูแลและพนักงานพร้อมสิทธิ์ RBAC (`owner` / `manager` / `staff`)
3. `categories` — หมวดหมู่อาหาร
4. `menu_items` — รายการอาหาร ราคา และสถานะพร้อมขาย
5. `menu_options` — กลุ่มตัวเลือกปรับแต่ง (`protein`, `spice`, `addon`, `custom`)
6. `menu_option_values` — ตัวเลือกย่อยและราคาเพิ่มเติม (`price_delta`)
7. `orders` — คำสั่งซื้อ หมายเลขคิวรายวัน (`001`), `public_token`, `idempotency_key`, สถานะ LINE Notify
8. `order_items` — Snapshot รายการอาหารและราคา ณ เวลาสั่ง (ไม่เปลี่ยนแม้แก้เมนูภายหลัง)
9. `order_item_options` — Snapshot ตัวเลือกและราคาเพิ่ม ณ เวลาสั่ง
10. `restaurant_settings` — การตั้งค่าร้าน, LINE Messaging API (Token เข้ารหัส), TTS และ QR Base URL

## การติดตั้งและใช้งานในเครื่อง (Local Development)

1. คัดลอกไฟล์สภาพแวดล้อม:
   ```bash
   cp .env.example .env.local
   ```
   แก้ไขค่า `JWT_SECRET` และ `SETTINGS_ENCRYPTION_KEY` เป็นสตริงสุ่ม 64 ตัวอักษร

2. เปิดฐานข้อมูล PostgreSQL ด้วย Docker Compose:
   ```bash
   docker compose up -d
   ```

3. ติดตั้ง Dependencies, สร้างตาราง (Migrate) และใส่ข้อมูลตัวอย่าง (Seed):
   ```bash
   npm install
   npm run db:setup
   ```

4. รันเซิร์ฟเวอร์พัฒนา:
   ```bash
   npm run dev
   ```

### ลิงก์และบัญชีทดลองเริ่มต้น (Seeded Accounts)

- **หน้าร้านสำหรับลูกค้า**: `http://localhost:3000/r/khnomjeen-banrao?table=5`
- **หน้าเข้าสู่ระบบหลังบ้าน**: `http://localhost:3000/admin/login`
  - เจ้าของร้าน (`owner`): `owner@banrao.th` / `Admin1234!`
  - พนักงานครัว (`staff`): `staff@banrao.th` / `Staff1234!`

> หมายเหตุ: ควรเปลี่ยนรหัสผ่านหรือลบผู้ใช้ตัวอย่างก่อนเปิดใช้งานจริงบน Production

## การตั้งค่า Production (Supabase + LINE + Netlify)

1. **Supabase PostgreSQL & Storage**:
   - นำ Connection String จาก Supabase มาใส่ในตัวแปร `DATABASE_URL` แล้วรัน `npm run db:migrate` และ `npm run db:seed`
   - สร้าง Public Bucket ชื่อ `menu-images` ใน Supabase Storage แล้วใส่ `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, และ `SUPABASE_STORAGE_BUCKET=menu-images`
2. **LINE Messaging API**:
   - สร้าง Messaging API Channel ใน LINE Developers Console เพื่อรับ **Channel Access Token** และ **User ID / Group ID** (`LINE_TARGET_ID`)
   - กรอกค่าผ่านหน้า **Admin > ตั้งค่าร้าน** (ระบบเข้ารหัส Token ด้วย AES-256-GCM ก่อนเก็บลง PostgreSQL) และกดปุ่ม **"ทดสอบส่งแจ้งเตือน LINE"**
3. **Deploy บน Netlify**:
   - เชื่อม Repository เข้า Netlify (ใช้ค่าจาก `netlify.toml` อัตโนมัติ)
   - เพิ่ม Environment Variables (`DATABASE_URL`, `JWT_SECRET`, `SETTINGS_ENCRYPTION_KEY`, `NEXT_PUBLIC_APP_URL`, `SUPABASE_*`) ใน Netlify Dashboard

## การทดสอบระบบ

```bash
npm test          # รัน Unit & API Integration Tests (Vitest)
npx tsc --noEmit  # ตรวจสอบ TypeScript
npm run lint      # ตรวจสอบ ESLint
npm run build     # ทดสอบ Build Production
```
