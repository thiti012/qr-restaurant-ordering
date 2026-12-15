import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const USER_ROLES = ["owner", "manager", "staff"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const OPTION_TYPES = ["size", "protein", "spice", "addon", "custom"] as const;
export type OptionType = (typeof OPTION_TYPES)[number];

export const SELECTION_TYPES = ["single", "multiple"] as const;
export type SelectionType = (typeof SELECTION_TYPES)[number];

export const ORDER_STATUSES = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "completed",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const LINE_NOTIFY_STATUSES = [
  "pending",
  "sent",
  "failed",
  "skipped",
] as const;
export type LineNotifyStatus = (typeof LINE_NOTIFY_STATUSES)[number];

// 1. restaurants
export const restaurants = pgTable("restaurants", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  nameEn: text("name_en"),
  description: text("description"),
  descriptionEn: text("description_en"),
  logoUrl: text("logo_url"),
  phone: text("phone"),
  address: text("address"),
  addressEn: text("address_en"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// 2. users
export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    role: text("role").$type<UserRole>().notNull().default("staff"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_users_restaurant").on(table.restaurantId),
    check("chk_users_role", sql`${table.role} IN ('owner', 'manager', 'staff')`),
  ],
);

// 3. categories
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameEn: text("name_en"),
    description: text("description"),
    descriptionEn: text("description_en"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_categories_restaurant_sort").on(
      table.restaurantId,
      table.sortOrder,
    ),
  ],
);

// 4. menu_items
export const menuItems = pgTable(
  "menu_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    nameEn: text("name_en"),
    description: text("description"),
    descriptionEn: text("description_en"),
    imageUrl: text("image_url"),
    basePrice: numeric("base_price", { precision: 10, scale: 2 }).notNull(),
    isAvailable: boolean("is_available").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_menu_items_lookup").on(
      table.restaurantId,
      table.categoryId,
      table.isAvailable,
      table.sortOrder,
    ),
    check("chk_menu_items_base_price", sql`${table.basePrice} >= 0`),
  ],
);

// 5. menu_options
export const menuOptions = pgTable(
  "menu_options",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    menuItemId: uuid("menu_item_id")
      .notNull()
      .references(() => menuItems.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameEn: text("name_en"),
    optionType: text("option_type")
      .$type<OptionType>()
      .notNull()
      .default("custom"),
    selectionType: text("selection_type")
      .$type<SelectionType>()
      .notNull()
      .default("single"),
    isRequired: boolean("is_required").notNull().default(false),
    minSelect: integer("min_select").notNull().default(0),
    maxSelect: integer("max_select").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_menu_options_item_sort").on(table.menuItemId, table.sortOrder),
    check(
      "chk_menu_options_type",
      sql`${table.optionType} IN ('size', 'protein', 'spice', 'addon', 'custom')`,
    ),
    check(
      "chk_menu_options_selection",
      sql`${table.selectionType} IN ('single', 'multiple')`,
    ),
    check(
      "chk_menu_options_bounds",
      sql`${table.minSelect} >= 0 AND ${table.maxSelect} >= 1`,
    ),
  ],
);

// 6. menu_option_values
export const menuOptionValues = pgTable(
  "menu_option_values",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    optionId: uuid("option_id")
      .notNull()
      .references(() => menuOptions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameEn: text("name_en"),
    priceDelta: numeric("price_delta", { precision: 10, scale: 2 })
      .notNull()
      .default("0.00"),
    isDefault: boolean("is_default").notNull().default(false),
    isAvailable: boolean("is_available").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_menu_option_values_option_sort").on(
      table.optionId,
      table.sortOrder,
    ),
    check("chk_menu_option_values_price", sql`${table.priceDelta} >= 0`),
  ],
);

// 7. orders
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    orderNumber: text("order_number").notNull(),
    orderDate: date("order_date", { mode: "string" }).notNull(),
    publicToken: text("public_token").notNull().unique(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    tableNumber: text("table_number"),
    customerName: text("customer_name"),
    customerNote: text("customer_note"),
    status: text("status").$type<OrderStatus>().notNull().default("pending"),
    subtotalAmount: numeric("subtotal_amount", {
      precision: 10,
      scale: 2,
    }).notNull(),
    discountAmount: numeric("discount_amount", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    totalAmount: numeric("total_amount", {
      precision: 10,
      scale: 2,
    }).notNull(),
    adjustmentNote: text("adjustment_note"),
    adjustedByName: text("adjusted_by_name"),
    adjustedAt: timestamp("adjusted_at", { withTimezone: true }),
    lineNotifyStatus: text("line_notify_status")
      .$type<LineNotifyStatus>()
      .notNull()
      .default("pending"),
    lineNotifyError: text("line_notify_error"),
    lineNotifyAttempts: integer("line_notify_attempts").notNull().default(0),
    lineNotifiedAt: timestamp("line_notified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_orders_restaurant_date_number").on(
      table.restaurantId,
      table.orderDate,
      table.orderNumber,
    ),
    index("idx_orders_restaurant_created").on(
      table.restaurantId,
      table.createdAt,
    ),
    index("idx_orders_restaurant_status_created").on(
      table.restaurantId,
      table.status,
      table.createdAt,
    ),
    index("idx_orders_restaurant_date").on(table.restaurantId, table.orderDate),
    check(
      "chk_orders_status",
      sql`${table.status} IN ('pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled')`,
    ),
    check(
      "chk_orders_line_status",
      sql`${table.lineNotifyStatus} IN ('pending', 'sent', 'failed', 'skipped')`,
    ),
    check(
      "chk_orders_amounts",
      sql`${table.subtotalAmount} >= 0 AND ${table.totalAmount} >= 0`,
    ),
  ],
);

// 8. order_items (Immutable snapshots of menu items at order time)
export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    menuItemId: uuid("menu_item_id").references(() => menuItems.id, {
      onDelete: "set null",
    }),
    itemNameSnapshot: text("item_name_snapshot").notNull(),
    itemNameEnSnapshot: text("item_name_en_snapshot"),
    basePriceSnapshot: numeric("base_price_snapshot", {
      precision: 10,
      scale: 2,
    }).notNull(),
    optionsTotalSnapshot: numeric("options_total_snapshot", {
      precision: 10,
      scale: 2,
    }).notNull(),
    unitPriceSnapshot: numeric("unit_price_snapshot", {
      precision: 10,
      scale: 2,
    }).notNull(),
    quantity: integer("quantity").notNull(),
    lineTotal: numeric("line_total", { precision: 10, scale: 2 }).notNull(),
    isComped: boolean("is_comped").notNull().default(false),
    compReason: text("comp_reason"),
    specialInstructions: text("special_instructions"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_order_items_order").on(table.orderId),
    check("chk_order_items_quantity", sql`${table.quantity} > 0`),
    check("chk_order_items_line_total", sql`${table.lineTotal} >= 0`),
  ],
);

// 9. order_item_options (Immutable snapshots of selected options at order time)
export const orderItemOptions = pgTable(
  "order_item_options",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderItemId: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    optionId: uuid("option_id").references(() => menuOptions.id, {
      onDelete: "set null",
    }),
    optionValueId: uuid("option_value_id").references(
      () => menuOptionValues.id,
      { onDelete: "set null" },
    ),
    optionNameSnapshot: text("option_name_snapshot").notNull(),
    optionNameEnSnapshot: text("option_name_en_snapshot"),
    optionTypeSnapshot: text("option_type_snapshot")
      .$type<OptionType>()
      .notNull(),
    valueNameSnapshot: text("value_name_snapshot").notNull(),
    valueNameEnSnapshot: text("value_name_en_snapshot"),
    priceDeltaSnapshot: numeric("price_delta_snapshot", {
      precision: 10,
      scale: 2,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_order_item_options_item").on(table.orderItemId),
    check(
      "chk_order_item_options_delta",
      sql`${table.priceDeltaSnapshot} >= 0`,
    ),
  ],
);

// 10. restaurant_settings
export const restaurantSettings = pgTable("restaurant_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  restaurantId: uuid("restaurant_id")
    .notNull()
    .unique()
    .references(() => restaurants.id, { onDelete: "cascade" }),
  lineEnabled: boolean("line_enabled").notNull().default(false),
  lineTargetId: text("line_target_id"),
  lineChannelAccessTokenEncrypted: text("line_channel_access_token_encrypted"),
  ttsEnabledDefault: boolean("tts_enabled_default").notNull().default(true),
  currencySymbol: text("currency_symbol").notNull().default("฿"),
  qrBaseUrl: text("qr_base_url"),
  defaultTablesCount: integer("default_tables_count").notNull().default(10),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Drizzle Relations
export const restaurantsRelations = relations(restaurants, ({ many, one }) => ({
  users: many(users),
  categories: many(categories),
  menuItems: many(menuItems),
  orders: many(orders),
  settings: one(restaurantSettings, {
    fields: [restaurants.id],
    references: [restaurantSettings.restaurantId],
  }),
}));

export const usersRelations = relations(users, ({ one }) => ({
  restaurant: one(restaurants, {
    fields: [users.restaurantId],
    references: [restaurants.id],
  }),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [categories.restaurantId],
    references: [restaurants.id],
  }),
  menuItems: many(menuItems),
}));

export const menuItemsRelations = relations(menuItems, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [menuItems.restaurantId],
    references: [restaurants.id],
  }),
  category: one(categories, {
    fields: [menuItems.categoryId],
    references: [categories.id],
  }),
  options: many(menuOptions),
}));

export const menuOptionsRelations = relations(menuOptions, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [menuOptions.restaurantId],
    references: [restaurants.id],
  }),
  menuItem: one(menuItems, {
    fields: [menuOptions.menuItemId],
    references: [menuItems.id],
  }),
  values: many(menuOptionValues),
}));

export const menuOptionValuesRelations = relations(
  menuOptionValues,
  ({ one }) => ({
    option: one(menuOptions, {
      fields: [menuOptionValues.optionId],
      references: [menuOptions.id],
    }),
  }),
);

export const ordersRelations = relations(orders, ({ one, many }) => ({
  restaurant: one(restaurants, {
    fields: [orders.restaurantId],
    references: [restaurants.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one, many }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  menuItem: one(menuItems, {
    fields: [orderItems.menuItemId],
    references: [menuItems.id],
  }),
  options: many(orderItemOptions),
}));

export const orderItemOptionsRelations = relations(
  orderItemOptions,
  ({ one }) => ({
    orderItem: one(orderItems, {
      fields: [orderItemOptions.orderItemId],
      references: [orderItems.id],
    }),
  }),
);

export const restaurantSettingsRelations = relations(
  restaurantSettings,
  ({ one }) => ({
    restaurant: one(restaurants, {
      fields: [restaurantSettings.restaurantId],
      references: [restaurants.id],
    }),
  }),
);
