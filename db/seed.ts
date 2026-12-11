import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { db, pool } from "./index";
import {
  categories,
  menuItems,
  menuOptions,
  menuOptionValues,
  restaurants,
  restaurantSettings,
  users,
  type OptionType,
  type SelectionType,
} from "./schema";

interface SeedOptionValue {
  name: string;
  priceDelta: string;
  isDefault?: boolean;
  sortOrder: number;
}

interface SeedOptionGroup {
  name: string;
  optionType: OptionType;
  selectionType: SelectionType;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  values: SeedOptionValue[];
}

interface SeedMenuItem {
  categoryName: string;
  name: string;
  description: string;
  imageUrl: string;
  basePrice: string;
  isAvailable: boolean;
  sortOrder: number;
  options: SeedOptionGroup[];
}

const STANDARD_SPICE_OPTIONS: SeedOptionGroup = {
  name: "ระดับความเผ็ด",
  optionType: "spice",
  selectionType: "single",
  isRequired: true,
  minSelect: 1,
  maxSelect: 1,
  sortOrder: 2,
  values: [
    { name: "ไม่เผ็ด", priceDelta: "0.00", sortOrder: 1 },
    { name: "เผ็ดน้อย", priceDelta: "0.00", sortOrder: 2 },
    { name: "เผ็ดกลาง", priceDelta: "0.00", isDefault: true, sortOrder: 3 },
    { name: "เผ็ดมาก", priceDelta: "0.00", sortOrder: 4 },
  ],
};

const STANDARD_ADDON_OPTIONS: SeedOptionGroup = {
  name: "เครื่องเคียง / เพิ่มเติม",
  optionType: "addon",
  selectionType: "multiple",
  isRequired: false,
  minSelect: 0,
  maxSelect: 5,
  sortOrder: 3,
  values: [
    { name: "เพิ่มเส้นขนมจีน", priceDelta: "15.00", sortOrder: 1 },
    { name: "ไข่ต้มยางมะตูม", priceDelta: "15.00", sortOrder: 2 },
    { name: "แคบหมูกรอบ", priceDelta: "20.00", sortOrder: 3 },
    { name: "ชุดผักสดและผักดองเพิ่ม", priceDelta: "15.00", sortOrder: 4 },
    { name: "ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)", priceDelta: "25.00", sortOrder: 5 },
  ],
};

const SEED_ITEMS: SeedMenuItem[] = [
  {
    categoryName: "ขนมจีน",
    name: "ขนมจีนน้ำเงี้ยว",
    description:
      "น้ำเงี้ยวสูตรต้นตำรับเชียงใหม่ เคี่ยวกับดอกงิ้วและถั่วเน่าแผ่น เสิร์ฟพร้อมเลือดหมูนุ่มและผักสด",
    imageUrl: "/images/menu/nam-ngiao.jpg",
    basePrice: "60.00",
    isAvailable: true,
    sortOrder: 1,
    options: [
      {
        name: "เลือกเนื้อสัตว์",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          { name: "หมูสับ + ซี่โครงหมูอ่อน", priceDelta: "0.00", isDefault: true, sortOrder: 1 },
          { name: "เนื้อน่องลายตุ๋น", priceDelta: "25.00", sortOrder: 2 },
          { name: "ไก่สับ + เลือดไก่", priceDelta: "0.00", sortOrder: 3 },
          { name: "พิเศษรวมมิตรหมูและซี่โครง", priceDelta: "20.00", sortOrder: 4 },
        ],
      },
      STANDARD_SPICE_OPTIONS,
      STANDARD_ADDON_OPTIONS,
    ],
  },
  {
    categoryName: "ขนมจีน",
    name: "ขนมจีนแกงเขียวหวาน",
    description:
      "พริกแกงเขียวหวานโขลกสด หอมใบโหระพาและกะทิคั้นสด เข้มข้นกลมกล่อม เสิร์ฟพร้อมมะเขือเปราะและพริกชี้ฟ้า",
    imageUrl: "/images/menu/green-curry.jpg",
    basePrice: "65.00",
    isAvailable: true,
    sortOrder: 2,
    options: [
      {
        name: "เลือกเนื้อสัตว์",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          { name: "ไก่เนื้อนุ่ม", priceDelta: "0.00", isDefault: true, sortOrder: 1 },
          { name: "หมูนุ่ม", priceDelta: "5.00", sortOrder: 2 },
          { name: "ลูกชิ้นปลากรายแท้", priceDelta: "15.00", sortOrder: 3 },
          { name: "เนื้อน่องลาย", priceDelta: "25.00", sortOrder: 4 },
        ],
      },
      STANDARD_SPICE_OPTIONS,
      STANDARD_ADDON_OPTIONS,
    ],
  },
  {
    categoryName: "ขนมจีน",
    name: "ขนมจีนน้ำยากะทิ",
    description:
      "น้ำยากะทิปลาช่อนนาเนื้อฟู หอมกระชายและสมุนไพรไทย ราดบนเส้นขนมจีนแป้งหมักนุ่มเหนียว",
    imageUrl: "/images/menu/nam-ya-kati.jpg",
    basePrice: "60.00",
    isAvailable: true,
    sortOrder: 3,
    options: [
      {
        name: "เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          { name: "เนื้อปลาช่อนล้วน", priceDelta: "0.00", isDefault: true, sortOrder: 1 },
          { name: "ปลาช่อน + ลูกชิ้นปลา", priceDelta: "15.00", sortOrder: 2 },
          { name: "ปลาช่อน + ตีนไก่ตุ๋น", priceDelta: "20.00", sortOrder: 3 },
        ],
      },
      STANDARD_SPICE_OPTIONS,
      STANDARD_ADDON_OPTIONS,
    ],
  },
  {
    categoryName: "ขนมจีน",
    name: "ขนมจีนน้ำยาป่า",
    description:
      "น้ำยาป่าแซ่บถึงใจ หอมปลาร้าต้มสุกสะอาดและกระชายตำละเอียด ไร้กะทิ ทานคู่ผักสดกรอบ",
    imageUrl: "/images/menu/nam-ya-pa.jpg",
    basePrice: "60.00",
    isAvailable: true,
    sortOrder: 4,
    options: [
      {
        name: "เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          { name: "เนื้อปลาดุก + ลูกชิ้นปลา", priceDelta: "0.00", isDefault: true, sortOrder: 1 },
          { name: "ตีนไก่ตุ๋นเปื่อย", priceDelta: "15.00", sortOrder: 2 },
          { name: "เนื้อปลา + ตีนไก่พิเศษ", priceDelta: "25.00", sortOrder: 3 },
        ],
      },
      STANDARD_SPICE_OPTIONS,
      STANDARD_ADDON_OPTIONS,
    ],
  },
  {
    categoryName: "เพิ่มเติม / Add-ons",
    name: "เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น",
    description: "ตักแยกถ้วยสำหรับเติมความอร่อยในชามโปรด เลือกได้ตามต้องการ",
    imageUrl: "/images/menu/addons-set.jpg",
    basePrice: "30.00",
    isAvailable: true,
    sortOrder: 1,
    options: [
      {
        name: "เลือกชนิดเนื้อสัตว์เพิ่ม",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          { name: "ตีนไก่ตุ๋น (4 ชิ้น)", priceDelta: "0.00", isDefault: true, sortOrder: 1 },
          { name: "ซี่โครงหมูอ่อนตุ๋น", priceDelta: "10.00", sortOrder: 2 },
          { name: "ลูกชิ้นปลากรายลวก", priceDelta: "5.00", sortOrder: 3 },
          { name: "เนื้อน่องลายตุ๋น", priceDelta: "20.00", sortOrder: 4 },
        ],
      },
    ],
  },
  {
    categoryName: "เพิ่มเติม / Add-ons",
    name: "ชุดผักสดและผักดองเพิ่ม",
    description: "ถั่วงอก ใบแมงลัก ถั่วฝักยาว กะหล่ำปลีซอย และผักกาดดองล้างสะอาด",
    imageUrl: "/images/menu/addons-set.jpg",
    basePrice: "15.00",
    isAvailable: true,
    sortOrder: 2,
    options: [],
  },
  {
    categoryName: "เพิ่มเติม / Add-ons",
    name: "แคบหมูและไข่ต้ม",
    description: "แคบหมูไร้มันทอดกรอบใหม่ๆ คู่ไข่ต้มยางมะตูม 1 ฟอง",
    imageUrl: "/images/menu/addons-set.jpg",
    basePrice: "25.00",
    isAvailable: true,
    sortOrder: 3,
    options: [],
  },
  {
    categoryName: "เพิ่มเติม / Add-ons",
    name: "ขนมจีนเส้นสดเพิ่ม",
    description: "เส้นขนมจีนจับพอดีคำ 2 จับ เสิร์ฟในจานแยก",
    imageUrl: "/images/menu/addons-set.jpg",
    basePrice: "15.00",
    isAvailable: true,
    sortOrder: 4,
    options: [],
  },
  {
    categoryName: "เครื่องดื่ม",
    name: "ชาไทยโบราณ",
    description: "ชาไทยชงสดเข้มข้น หอมกลิ่นใบชาแท้ หวานมันกลมกล่อม",
    imageUrl: "/images/menu/thai-tea.jpg",
    basePrice: "35.00",
    isAvailable: true,
    sortOrder: 1,
    options: [
      {
        name: "ระดับความหวาน",
        optionType: "custom",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          { name: "หวานปกติ (100%)", priceDelta: "0.00", isDefault: true, sortOrder: 1 },
          { name: "หวานน้อย (50%)", priceDelta: "0.00", sortOrder: 2 },
          { name: "ไม่หวาน (0%)", priceDelta: "0.00", sortOrder: 3 },
        ],
      },
    ],
  },
  {
    categoryName: "เครื่องดื่ม",
    name: "น้ำเก๊กฮวยเย็น",
    description: "เก๊กฮวยดอกเหลืองต้มสด หวานอ่อนชื่นใจ ช่วยดับเผ็ดได้ดี",
    imageUrl: "/images/menu/thai-tea.jpg",
    basePrice: "25.00",
    isAvailable: true,
    sortOrder: 2,
    options: [],
  },
];

async function seed() {
  const defaultSlug = process.env.DEFAULT_RESTAURANT_SLUG || "khnomjeen-banrao";

  // 1. Upsert restaurant
  let [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.slug, defaultSlug));

  if (!restaurant) {
    [restaurant] = await db
      .insert(restaurants)
      .values({
        slug: defaultSlug,
        name: "ร้านขนมจีนบ้านเรา",
        description:
          "ขนมจีนเส้นสดทำใหม่ทุกวัน น้ำแกงสูตรต้นตำรับเข้มข้น เสิร์ฟพร้อมผักสดปลอดสาร",
        phone: "081-234-5678",
        address: "123 ถนนนิมมานเหมินท์ ต.สุเทพ อ.เมือง จ.เชียงใหม่",
        isActive: true,
      })
      .returning();
    console.log(`Created restaurant: ${restaurant.name} (${restaurant.slug})`);
  } else {
    console.log(`Restaurant already exists: ${restaurant.name}`);
  }

  // 2. Ensure restaurant_settings
  const [existingSettings] = await db
    .select()
    .from(restaurantSettings)
    .where(eq(restaurantSettings.restaurantId, restaurant.id));

  if (!existingSettings) {
    await db.insert(restaurantSettings).values({
      restaurantId: restaurant.id,
      lineEnabled: false,
      ttsEnabledDefault: true,
      currencySymbol: "฿",
      qrBaseUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      defaultTablesCount: 10,
    });
    console.log("Created default restaurant settings");
  }

  // 3. Ensure admin users
  const ownerPasswordHash = await bcrypt.hash("Admin1234!", 10);
  const staffPasswordHash = await bcrypt.hash("Staff1234!", 10);

  const seedUsers = [
    {
      email: "owner@banrao.th",
      name: "เจ้าของร้าน (Admin)",
      role: "owner" as const,
      passwordHash: ownerPasswordHash,
    },
    {
      email: "staff@banrao.th",
      name: "พนักงานครัว",
      role: "staff" as const,
      passwordHash: staffPasswordHash,
    },
  ];

  for (const u of seedUsers) {
    const [existingUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, u.email));
    if (!existingUser) {
      await db.insert(users).values({
        restaurantId: restaurant.id,
        email: u.email,
        passwordHash: u.passwordHash,
        name: u.name,
        role: u.role,
        isActive: true,
      });
      console.log(`Created user: ${u.email} (${u.role})`);
    }
  }

  // 4. Ensure categories
  const categorySpecs = [
    {
      name: "ขนมจีน",
      description: "ขนมจีนเส้นสดพร้อมน้ำแกงสูตรต้นตำรับ ปรับแต่งเนื้อสัตว์และความเผ็ดได้",
      sortOrder: 1,
    },
    {
      name: "เพิ่มเติม / Add-ons",
      description: "เพิ่มเนื้อสัตว์ ผักสด แคบหมู ไข่ต้ม และเส้นขนมจีน",
      sortOrder: 2,
    },
    {
      name: "เครื่องดื่ม",
      description: "เครื่องดื่มเย็นชื่นใจ ดับความเผ็ดร้อน",
      sortOrder: 3,
    },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categorySpecs) {
    const [existingCat] = await db
      .select()
      .from(categories)
      .where(
        and(
          eq(categories.restaurantId, restaurant.id),
          eq(categories.name, cat.name),
        ),
      );
    if (existingCat) {
      categoryMap.set(cat.name, existingCat.id);
    } else {
      const [inserted] = await db
        .insert(categories)
        .values({
          restaurantId: restaurant.id,
          name: cat.name,
          description: cat.description,
          sortOrder: cat.sortOrder,
          isActive: true,
        })
        .returning();
      categoryMap.set(cat.name, inserted.id);
      console.log(`Created category: ${cat.name}`);
    }
  }

  // 5. Ensure menu items & option groups
  for (const item of SEED_ITEMS) {
    const categoryId = categoryMap.get(item.categoryName);
    if (!categoryId) continue;

    const [existingItem] = await db
      .select()
      .from(menuItems)
      .where(
        and(
          eq(menuItems.restaurantId, restaurant.id),
          eq(menuItems.name, item.name),
        ),
      );

    if (existingItem) {
      continue;
    }

    const [insertedItem] = await db
      .insert(menuItems)
      .values({
        restaurantId: restaurant.id,
        categoryId,
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl,
        basePrice: item.basePrice,
        isAvailable: item.isAvailable,
        sortOrder: item.sortOrder,
      })
      .returning();

    for (const opt of item.options) {
      const [insertedOpt] = await db
        .insert(menuOptions)
        .values({
          restaurantId: restaurant.id,
          menuItemId: insertedItem.id,
          name: opt.name,
          optionType: opt.optionType,
          selectionType: opt.selectionType,
          isRequired: opt.isRequired,
          minSelect: opt.minSelect,
          maxSelect: opt.maxSelect,
          sortOrder: opt.sortOrder,
        })
        .returning();

      for (const val of opt.values) {
        await db.insert(menuOptionValues).values({
          optionId: insertedOpt.id,
          name: val.name,
          priceDelta: val.priceDelta,
          isDefault: Boolean(val.isDefault),
          isAvailable: true,
          sortOrder: val.sortOrder,
        });
      }
    }
    console.log(`Created menu item: ${item.name}`);
  }

  console.log("Seed completed successfully.");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
