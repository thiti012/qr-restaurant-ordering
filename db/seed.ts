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
  nameEn: string;
  priceDelta: string;
  isDefault?: boolean;
  sortOrder: number;
}

interface SeedOptionGroup {
  name: string;
  nameEn: string;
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
  nameEn: string;
  description: string;
  descriptionEn: string;
  imageUrl: string;
  basePrice: string;
  isAvailable: boolean;
  sortOrder: number;
  options: SeedOptionGroup[];
}

const STANDARD_SPICE_OPTIONS: SeedOptionGroup = {
  name: "ระดับความเผ็ด",
  nameEn: "Spice Level",
  optionType: "spice",
  selectionType: "single",
  isRequired: true,
  minSelect: 1,
  maxSelect: 1,
  sortOrder: 2,
  values: [
    { name: "ไม่เผ็ด", nameEn: "Not Spicy", priceDelta: "0.00", sortOrder: 1 },
    { name: "เผ็ดน้อย", nameEn: "Mild", priceDelta: "0.00", sortOrder: 2 },
    {
      name: "เผ็ดกลาง",
      nameEn: "Medium Spicy",
      priceDelta: "0.00",
      isDefault: true,
      sortOrder: 3,
    },
    { name: "เผ็ดมาก", nameEn: "Very Spicy", priceDelta: "0.00", sortOrder: 4 },
  ],
};

const STANDARD_ADDON_OPTIONS: SeedOptionGroup = {
  name: "เครื่องเคียง / เพิ่มเติม",
  nameEn: "Side Dishes / Add-ons",
  optionType: "addon",
  selectionType: "multiple",
  isRequired: false,
  minSelect: 0,
  maxSelect: 5,
  sortOrder: 3,
  values: [
    {
      name: "เพิ่มเส้นขนมจีน",
      nameEn: "Extra Rice Noodles",
      priceDelta: "15.00",
      sortOrder: 1,
    },
    {
      name: "ไข่ต้มยางมะตูม",
      nameEn: "Soft-Boiled Egg",
      priceDelta: "15.00",
      sortOrder: 2,
    },
    {
      name: "แคบหมูกรอบ",
      nameEn: "Crispy Pork Rinds",
      priceDelta: "20.00",
      sortOrder: 3,
    },
    {
      name: "ชุดผักสดและผักดองเพิ่ม",
      nameEn: "Extra Fresh & Pickled Vegetables",
      priceDelta: "15.00",
      sortOrder: 4,
    },
    {
      name: "ตีนไก่ตุ๋นเปื่อย (3 ชิ้น)",
      nameEn: "Braised Chicken Feet (3 pcs)",
      priceDelta: "25.00",
      sortOrder: 5,
    },
  ],
};

const SEED_ITEMS: SeedMenuItem[] = [
  {
    categoryName: "ขนมจีน",
    name: "ขนมจีนน้ำเงี้ยว",
    nameEn: "Kanom Jeen Nam Ngiao (Northern Thai Pork & Tomato Noodle Soup)",
    description:
      "น้ำเงี้ยวสูตรต้นตำรับเชียงใหม่ เคี่ยวกับดอกงิ้วและถั่วเน่าแผ่น เสิร์ฟพร้อมเลือดหมูนุ่มและผักสด",
    descriptionEn:
      "Authentic Chiang Mai recipe simmered with red cotton tree flowers and fermented soybean, served with tender pork blood jelly and fresh herbs",
    imageUrl: "/images/menu/nam-ngiao.jpg",
    basePrice: "60.00",
    isAvailable: true,
    sortOrder: 1,
    options: [
      {
        name: "เลือกเนื้อสัตว์",
        nameEn: "Choose Protein",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          {
            name: "หมูสับ + ซี่โครงหมูอ่อน",
            nameEn: "Minced Pork & Soft Pork Ribs",
            priceDelta: "0.00",
            isDefault: true,
            sortOrder: 1,
          },
          {
            name: "เนื้อน่องลายตุ๋น",
            nameEn: "Braised Beef Shank",
            priceDelta: "25.00",
            sortOrder: 2,
          },
          {
            name: "ไก่สับ + เลือดไก่",
            nameEn: "Minced Chicken & Chicken Blood Jelly",
            priceDelta: "0.00",
            sortOrder: 3,
          },
          {
            name: "พิเศษรวมมิตรหมูและซี่โครง",
            nameEn: "Special Pork & Ribs Combo",
            priceDelta: "20.00",
            sortOrder: 4,
          },
        ],
      },
      STANDARD_SPICE_OPTIONS,
      STANDARD_ADDON_OPTIONS,
    ],
  },
  {
    categoryName: "ขนมจีน",
    name: "ขนมจีนแกงเขียวหวาน",
    nameEn: "Kanom Jeen Green Curry",
    description:
      "พริกแกงเขียวหวานโขลกสด หอมใบโหระพาและกะทิคั้นสด เข้มข้นกลมกล่อม เสิร์ฟพร้อมมะเขือเปราะและพริกชี้ฟ้า",
    descriptionEn:
      "Freshly pounded green curry paste fragrant with sweet basil and rich coconut milk, served with Thai eggplant and chili",
    imageUrl: "/images/menu/green-curry.jpg",
    basePrice: "65.00",
    isAvailable: true,
    sortOrder: 2,
    options: [
      {
        name: "เลือกเนื้อสัตว์",
        nameEn: "Choose Protein",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          {
            name: "ไก่เนื้อนุ่ม",
            nameEn: "Tender Chicken",
            priceDelta: "0.00",
            isDefault: true,
            sortOrder: 1,
          },
          {
            name: "หมูนุ่ม",
            nameEn: "Tender Pork",
            priceDelta: "5.00",
            sortOrder: 2,
          },
          {
            name: "ลูกชิ้นปลากรายแท้",
            nameEn: "Authentic Clown Knifefish Balls",
            priceDelta: "15.00",
            sortOrder: 3,
          },
          {
            name: "เนื้อน่องลาย",
            nameEn: "Beef Shank",
            priceDelta: "25.00",
            sortOrder: 4,
          },
        ],
      },
      STANDARD_SPICE_OPTIONS,
      STANDARD_ADDON_OPTIONS,
    ],
  },
  {
    categoryName: "ขนมจีน",
    name: "ขนมจีนน้ำยากะทิ",
    nameEn: "Kanom Jeen Coconut Fish Curry (Nam Ya Kati)",
    description:
      "น้ำยากะทิปลาช่อนนาเนื้อฟู หอมกระชายและสมุนไพรไทย ราดบนเส้นขนมจีนแป้งหมักนุ่มเหนียว",
    descriptionEn:
      "Rich coconut curry with fluffy snakehead fish, aromatic fingerroot and Thai herbs poured over soft fermented rice noodles",
    imageUrl: "/images/menu/nam-ya-kati.jpg",
    basePrice: "60.00",
    isAvailable: true,
    sortOrder: 3,
    options: [
      {
        name: "เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก",
        nameEn: "Choose Protein / Main Topping",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          {
            name: "เนื้อปลาช่อนล้วน",
            nameEn: "Pure Snakehead Fish",
            priceDelta: "0.00",
            isDefault: true,
            sortOrder: 1,
          },
          {
            name: "ปลาช่อน + ลูกชิ้นปลา",
            nameEn: "Snakehead Fish & Fish Balls",
            priceDelta: "15.00",
            sortOrder: 2,
          },
          {
            name: "ปลาช่อน + ตีนไก่ตุ๋น",
            nameEn: "Snakehead Fish & Braised Chicken Feet",
            priceDelta: "20.00",
            sortOrder: 3,
          },
        ],
      },
      STANDARD_SPICE_OPTIONS,
      STANDARD_ADDON_OPTIONS,
    ],
  },
  {
    categoryName: "ขนมจีน",
    name: "ขนมจีนน้ำยาป่า",
    nameEn: "Kanom Jeen Spicy Jungle Fish Curry (Nam Ya Pa)",
    description:
      "น้ำยาป่าแซ่บถึงใจ หอมปลาร้าต้มสุกสะอาดและกระชายตำละเอียด ไร้กะทิ ทานคู่ผักสดกรอบ",
    descriptionEn:
      "Bold, spicy clear herb curry with aromatic fermented fish sauce and fingerroot (no coconut milk), paired with crisp fresh vegetables",
    imageUrl: "/images/menu/nam-ya-pa.jpg",
    basePrice: "60.00",
    isAvailable: true,
    sortOrder: 4,
    options: [
      {
        name: "เลือกเนื้อสัตว์ / ท็อปปิ้งหลัก",
        nameEn: "Choose Protein / Main Topping",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          {
            name: "เนื้อปลาดุก + ลูกชิ้นปลา",
            nameEn: "Catfish & Fish Balls",
            priceDelta: "0.00",
            isDefault: true,
            sortOrder: 1,
          },
          {
            name: "ตีนไก่ตุ๋นเปื่อย",
            nameEn: "Tender Braised Chicken Feet",
            priceDelta: "15.00",
            sortOrder: 2,
          },
          {
            name: "เนื้อปลา + ตีนไก่พิเศษ",
            nameEn: "Special Fish & Chicken Feet",
            priceDelta: "25.00",
            sortOrder: 3,
          },
        ],
      },
      STANDARD_SPICE_OPTIONS,
      STANDARD_ADDON_OPTIONS,
    ],
  },
  {
    categoryName: "เพิ่มเติม / Add-ons",
    name: "เพิ่มเนื้อสัตว์ / ตีนไก่ตุ๋น",
    nameEn: "Extra Meat / Braised Chicken Feet",
    description: "ตักแยกถ้วยสำหรับเติมความอร่อยในชามโปรด เลือกได้ตามต้องการ",
    descriptionEn: "Served in a separate side bowl to add to your favorite dish",
    imageUrl: "/images/menu/addons-set.jpg",
    basePrice: "30.00",
    isAvailable: true,
    sortOrder: 1,
    options: [
      {
        name: "เลือกชนิดเนื้อสัตว์เพิ่ม",
        nameEn: "Choose Extra Meat",
        optionType: "protein",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          {
            name: "ตีนไก่ตุ๋น (4 ชิ้น)",
            nameEn: "Braised Chicken Feet (4 pcs)",
            priceDelta: "0.00",
            isDefault: true,
            sortOrder: 1,
          },
          {
            name: "ซี่โครงหมูอ่อนตุ๋น",
            nameEn: "Braised Soft Pork Ribs",
            priceDelta: "10.00",
            sortOrder: 2,
          },
          {
            name: "ลูกชิ้นปลากรายลวก",
            nameEn: "Boiled Clown Knifefish Balls",
            priceDelta: "5.00",
            sortOrder: 3,
          },
          {
            name: "เนื้อน่องลายตุ๋น",
            nameEn: "Braised Beef Shank",
            priceDelta: "20.00",
            sortOrder: 4,
          },
        ],
      },
    ],
  },
  {
    categoryName: "เพิ่มเติม / Add-ons",
    name: "ชุดผักสดและผักดองเพิ่ม",
    nameEn: "Extra Fresh Herbs & Pickled Mustard Greens",
    description: "ถั่วงอก ใบแมงลัก ถั่วฝักยาว กะหล่ำปลีซอย และผักกาดดองล้างสะอาด",
    descriptionEn:
      "Bean sprouts, lemon basil, yardlong beans, shredded cabbage, and pickled mustard greens",
    imageUrl: "/images/menu/addons-set.jpg",
    basePrice: "15.00",
    isAvailable: true,
    sortOrder: 2,
    options: [],
  },
  {
    categoryName: "เพิ่มเติม / Add-ons",
    name: "แคบหมูและไข่ต้ม",
    nameEn: "Crispy Pork Rinds & Soft-Boiled Egg",
    description: "แคบหมูไร้มันทอดกรอบใหม่ๆ คู่ไข่ต้มยางมะตูม 1 ฟอง",
    descriptionEn:
      "Freshly fried lean crispy pork rinds paired with 1 soft-boiled egg",
    imageUrl: "/images/menu/addons-set.jpg",
    basePrice: "25.00",
    isAvailable: true,
    sortOrder: 3,
    options: [],
  },
  {
    categoryName: "เพิ่มเติม / Add-ons",
    name: "ขนมจีนเส้นสดเพิ่ม",
    nameEn: "Extra Fresh Rice Noodles",
    description: "เส้นขนมจีนจับพอดีคำ 2 จับ เสิร์ฟในจานแยก",
    descriptionEn:
      "2 portions of bite-sized fresh rice noodles served on a separate plate",
    imageUrl: "/images/menu/addons-set.jpg",
    basePrice: "15.00",
    isAvailable: true,
    sortOrder: 4,
    options: [],
  },
  {
    categoryName: "เครื่องดื่ม",
    name: "ชาไทยโบราณ",
    nameEn: "Traditional Thai Iced Tea",
    description: "ชาไทยชงสดเข้มข้น หอมกลิ่นใบชาแท้ หวานมันกลมกล่อม",
    descriptionEn:
      "Freshly brewed rich Thai tea, fragrant, creamy, and perfectly balanced",
    imageUrl: "/images/menu/thai-tea.jpg",
    basePrice: "35.00",
    isAvailable: true,
    sortOrder: 1,
    options: [
      {
        name: "ระดับความหวาน",
        nameEn: "Sweetness Level",
        optionType: "custom",
        selectionType: "single",
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        values: [
          {
            name: "หวานปกติ (100%)",
            nameEn: "Normal Sweet (100%)",
            priceDelta: "0.00",
            isDefault: true,
            sortOrder: 1,
          },
          {
            name: "หวานน้อย (50%)",
            nameEn: "Less Sweet (50%)",
            priceDelta: "0.00",
            sortOrder: 2,
          },
          {
            name: "ไม่หวาน (0%)",
            nameEn: "Unsweetened (0%)",
            priceDelta: "0.00",
            sortOrder: 3,
          },
        ],
      },
    ],
  },
  {
    categoryName: "เครื่องดื่ม",
    name: "น้ำเก๊กฮวยเย็น",
    nameEn: "Iced Chrysanthemum Tea",
    description: "เก๊กฮวยดอกเหลืองต้มสด หวานอ่อนชื่นใจ ช่วยดับเผ็ดได้ดี",
    descriptionEn:
      "Freshly brewed lightly sweetened chrysanthemum tea, refreshing and great for cooling down spice",
    imageUrl: "/images/menu/thai-tea.jpg",
    basePrice: "25.00",
    isAvailable: true,
    sortOrder: 2,
    options: [],
  },
];

async function seed() {
  const defaultSlug = process.env.DEFAULT_RESTAURANT_SLUG || "khnomjeen-banrao";

  const restaurantEn = {
    nameEn: "Baan Rao Kanom Jeen",
    descriptionEn:
      "Fresh handmade rice noodles made daily with authentic Northern & Thai curries, served with pesticide-free fresh vegetables.",
    addressEn: "123 Nimmanhaemin Rd, Suthep, Mueang, Chiang Mai",
  };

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
        nameEn: restaurantEn.nameEn,
        description:
          "ขนมจีนเส้นสดทำใหม่ทุกวัน น้ำแกงสูตรต้นตำรับเข้มข้น เสิร์ฟพร้อมผักสดปลอดสาร",
        descriptionEn: restaurantEn.descriptionEn,
        phone: "081-234-5678",
        address: "123 ถนนนิมมานเหมินท์ ต.สุเทพ อ.เมือง จ.เชียงใหม่",
        addressEn: restaurantEn.addressEn,
        isActive: true,
      })
      .returning();
    console.log(`Created restaurant: ${restaurant.name} (${restaurant.slug})`);
  } else {
    if (!restaurant.nameEn || !restaurant.descriptionEn || !restaurant.addressEn) {
      await db
        .update(restaurants)
        .set({
          nameEn: restaurant.nameEn ?? restaurantEn.nameEn,
          descriptionEn: restaurant.descriptionEn ?? restaurantEn.descriptionEn,
          addressEn: restaurant.addressEn ?? restaurantEn.addressEn,
        })
        .where(eq(restaurants.id, restaurant.id));
    }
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
      nameEn: "Kanom Jeen (Thai Rice Noodles)",
      description:
        "ขนมจีนเส้นสดพร้อมน้ำแกงสูตรต้นตำรับ ปรับแต่งเนื้อสัตว์และความเผ็ดได้",
      descriptionEn:
        "Fresh rice noodles with authentic Thai curries — customize your protein and spice level",
      sortOrder: 1,
    },
    {
      name: "เพิ่มเติม / Add-ons",
      nameEn: "Add-ons & Sides",
      description: "เพิ่มเนื้อสัตว์ ผักสด แคบหมู ไข่ต้ม และเส้นขนมจีน",
      descriptionEn:
        "Extra meats, fresh vegetables, crispy pork rinds, boiled eggs, and extra noodles",
      sortOrder: 2,
    },
    {
      name: "เครื่องดื่ม",
      nameEn: "Drinks",
      description: "เครื่องดื่มเย็นชื่นใจ ดับความเผ็ดร้อน",
      descriptionEn: "Refreshing iced drinks to cool down the spice",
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
      if (!existingCat.nameEn || !existingCat.descriptionEn) {
        await db
          .update(categories)
          .set({
            nameEn: existingCat.nameEn ?? cat.nameEn,
            descriptionEn: existingCat.descriptionEn ?? cat.descriptionEn,
          })
          .where(eq(categories.id, existingCat.id));
      }
      categoryMap.set(cat.name, existingCat.id);
    } else {
      const [inserted] = await db
        .insert(categories)
        .values({
          restaurantId: restaurant.id,
          name: cat.name,
          nameEn: cat.nameEn,
          description: cat.description,
          descriptionEn: cat.descriptionEn,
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
      if (!existingItem.nameEn || !existingItem.descriptionEn) {
        await db
          .update(menuItems)
          .set({
            nameEn: existingItem.nameEn ?? item.nameEn,
            descriptionEn: existingItem.descriptionEn ?? item.descriptionEn,
          })
          .where(eq(menuItems.id, existingItem.id));
      }

      const existingOptions = await db
        .select()
        .from(menuOptions)
        .where(eq(menuOptions.menuItemId, existingItem.id));

      for (const opt of item.options) {
        const matchedOpt = existingOptions.find((o) => o.name === opt.name);
        if (!matchedOpt) continue;
        if (!matchedOpt.nameEn) {
          await db
            .update(menuOptions)
            .set({ nameEn: opt.nameEn })
            .where(eq(menuOptions.id, matchedOpt.id));
        }

        const existingVals = await db
          .select()
          .from(menuOptionValues)
          .where(eq(menuOptionValues.optionId, matchedOpt.id));
        for (const val of opt.values) {
          const matchedVal = existingVals.find((v) => v.name === val.name);
          if (matchedVal && !matchedVal.nameEn) {
            await db
              .update(menuOptionValues)
              .set({ nameEn: val.nameEn })
              .where(eq(menuOptionValues.id, matchedVal.id));
          }
        }
      }
      continue;
    }

    const [insertedItem] = await db
      .insert(menuItems)
      .values({
        restaurantId: restaurant.id,
        categoryId,
        name: item.name,
        nameEn: item.nameEn,
        description: item.description,
        descriptionEn: item.descriptionEn,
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
          nameEn: opt.nameEn,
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
          nameEn: val.nameEn,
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
