import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import {
  categories,
  menuItems,
  menuOptions,
  menuOptionValues,
  restaurants,
  restaurantSettings,
  type OptionType,
  type SelectionType,
} from "../../db/schema";

export interface PublicOptionValueDTO {
  id: string;
  optionId: string;
  name: string;
  priceDelta: number;
  isDefault: boolean;
  isAvailable: boolean;
  sortOrder: number;
}

export interface PublicOptionDTO {
  id: string;
  menuItemId: string;
  name: string;
  optionType: OptionType;
  selectionType: SelectionType;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  values: PublicOptionValueDTO[];
}

export interface PublicMenuItemDTO {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  basePrice: number;
  isAvailable: boolean;
  sortOrder: number;
  options: PublicOptionDTO[];
}

export interface PublicCategoryDTO {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
}

export interface PublicRestaurantDTO {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  phone: string | null;
  address: string | null;
  currencySymbol: string;
}

export interface PublicMenuPayload {
  restaurant: PublicRestaurantDTO;
  categories: PublicCategoryDTO[];
  items: PublicMenuItemDTO[];
}

export async function getDefaultRestaurantSlug(): Promise<string> {
  const configuredSlug = process.env.DEFAULT_RESTAURANT_SLUG;
  if (configuredSlug) {
    const [found] = await db
      .select({ slug: restaurants.slug })
      .from(restaurants)
      .where(
        and(eq(restaurants.slug, configuredSlug), eq(restaurants.isActive, true)),
      )
      .limit(1);
    if (found) return found.slug;
  }

  const [firstActive] = await db
    .select({ slug: restaurants.slug })
    .from(restaurants)
    .where(eq(restaurants.isActive, true))
    .orderBy(asc(restaurants.createdAt))
    .limit(1);

  return firstActive?.slug ?? "khnomjeen-banrao";
}

export async function getPublicRestaurantBySlug(
  slug: string,
): Promise<PublicRestaurantDTO | null> {
  const [row] = await db
    .select({
      id: restaurants.id,
      slug: restaurants.slug,
      name: restaurants.name,
      description: restaurants.description,
      logoUrl: restaurants.logoUrl,
      phone: restaurants.phone,
      address: restaurants.address,
      currencySymbol: restaurantSettings.currencySymbol,
    })
    .from(restaurants)
    .leftJoin(
      restaurantSettings,
      eq(restaurantSettings.restaurantId, restaurants.id),
    )
    .where(and(eq(restaurants.slug, slug), eq(restaurants.isActive, true)))
    .limit(1);

  if (!row) return null;

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    logoUrl: row.logoUrl,
    phone: row.phone,
    address: row.address,
    currencySymbol: row.currencySymbol ?? "฿",
  };
}

async function attachOptionsToItems(
  rawItems: Array<typeof menuItems.$inferSelect>,
): Promise<PublicMenuItemDTO[]> {
  if (rawItems.length === 0) return [];

  const itemIds = rawItems.map((i) => i.id);
  const rawOptions = await db
    .select()
    .from(menuOptions)
    .where(inArray(menuOptions.menuItemId, itemIds))
    .orderBy(asc(menuOptions.sortOrder), asc(menuOptions.createdAt));

  const optionIds = rawOptions.map((o) => o.id);
  const rawValues =
    optionIds.length > 0
      ? await db
          .select()
          .from(menuOptionValues)
          .where(
            and(
              inArray(menuOptionValues.optionId, optionIds),
              eq(menuOptionValues.isAvailable, true),
            ),
          )
          .orderBy(
            asc(menuOptionValues.sortOrder),
            asc(menuOptionValues.createdAt),
          )
      : [];

  const valuesByOption = new Map<string, PublicOptionValueDTO[]>();
  for (const val of rawValues) {
    const list = valuesByOption.get(val.optionId) ?? [];
    list.push({
      id: val.id,
      optionId: val.optionId,
      name: val.name,
      priceDelta: Number.parseFloat(val.priceDelta),
      isDefault: val.isDefault,
      isAvailable: val.isAvailable,
      sortOrder: val.sortOrder,
    });
    valuesByOption.set(val.optionId, list);
  }

  const optionsByItem = new Map<string, PublicOptionDTO[]>();
  for (const opt of rawOptions) {
    const vals = valuesByOption.get(opt.id) ?? [];
    if (vals.length === 0) continue;
    const list = optionsByItem.get(opt.menuItemId) ?? [];
    list.push({
      id: opt.id,
      menuItemId: opt.menuItemId,
      name: opt.name,
      optionType: opt.optionType,
      selectionType: opt.selectionType,
      isRequired: opt.isRequired,
      minSelect: opt.minSelect,
      maxSelect: opt.maxSelect,
      sortOrder: opt.sortOrder,
      values: vals,
    });
    optionsByItem.set(opt.menuItemId, list);
  }

  return rawItems.map((item) => ({
    id: item.id,
    restaurantId: item.restaurantId,
    categoryId: item.categoryId,
    name: item.name,
    description: item.description,
    imageUrl: item.imageUrl,
    basePrice: Number.parseFloat(item.basePrice),
    isAvailable: item.isAvailable,
    sortOrder: item.sortOrder,
    options: optionsByItem.get(item.id) ?? [],
  }));
}

export async function getPublicMenuBySlug(
  slug: string,
): Promise<PublicMenuPayload | null> {
  const restaurant = await getPublicRestaurantBySlug(slug);
  if (!restaurant) return null;

  const activeCategories = await db
    .select({
      id: categories.id,
      name: categories.name,
      description: categories.description,
      sortOrder: categories.sortOrder,
    })
    .from(categories)
    .where(
      and(
        eq(categories.restaurantId, restaurant.id),
        eq(categories.isActive, true),
      ),
    )
    .orderBy(asc(categories.sortOrder), asc(categories.createdAt));

  const activeCategoryIds = activeCategories.map((c) => c.id);
  const rawItems =
    activeCategoryIds.length > 0
      ? await db
          .select()
          .from(menuItems)
          .where(
            and(
              eq(menuItems.restaurantId, restaurant.id),
              inArray(menuItems.categoryId, activeCategoryIds),
            ),
          )
          .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt))
      : [];

  const items = await attachOptionsToItems(rawItems);

  return {
    restaurant,
    categories: activeCategories,
    items,
  };
}

export async function getPublicMenuItemById(
  slug: string,
  itemId: string,
): Promise<{
  restaurant: PublicRestaurantDTO;
  category: PublicCategoryDTO | null;
  item: PublicMenuItemDTO;
} | null> {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(itemId)) return null;

  const restaurant = await getPublicRestaurantBySlug(slug);
  if (!restaurant) return null;

  const [rawItem] = await db
    .select()
    .from(menuItems)
    .where(
      and(
        eq(menuItems.id, itemId),
        eq(menuItems.restaurantId, restaurant.id),
      ),
    )
    .limit(1);

  if (!rawItem) return null;

  const [cat] = await db
    .select({
      id: categories.id,
      name: categories.name,
      description: categories.description,
      sortOrder: categories.sortOrder,
    })
    .from(categories)
    .where(
      and(
        eq(categories.id, rawItem.categoryId),
        eq(categories.isActive, true),
      ),
    )
    .limit(1);

  if (!cat) return null;

  const [item] = await attachOptionsToItems([rawItem]);
  return {
    restaurant,
    category: cat,
    item,
  };
}
