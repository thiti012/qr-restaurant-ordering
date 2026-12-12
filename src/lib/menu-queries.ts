import { cache } from "react";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  restaurants,
  restaurantSettings,
  type OptionType,
  type SelectionType,
} from "../../db/schema";
import {
  cachedQuery,
  DEFAULT_SLUG_TAG,
  menuTag,
  PUBLIC_MENU_REVALIDATE_SECONDS,
  restaurantTag,
} from "./cache";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PublicOptionValueDTO {
  id: string;
  optionId: string;
  name: string;
  nameEn: string | null;
  priceDelta: number;
  isDefault: boolean;
  isAvailable: boolean;
  sortOrder: number;
}

export interface PublicOptionDTO {
  id: string;
  menuItemId: string;
  name: string;
  nameEn: string | null;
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
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  basePrice: number;
  isAvailable: boolean;
  sortOrder: number;
  options: PublicOptionDTO[];
}

export interface PublicCategoryDTO {
  id: string;
  name: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  sortOrder: number;
}

export interface PublicRestaurantDTO {
  id: string;
  slug: string;
  name: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  logoUrl: string | null;
  phone: string | null;
  address: string | null;
  addressEn: string | null;
  currencySymbol: string;
}

export interface PublicMenuPayload {
  restaurant: PublicRestaurantDTO;
  categories: PublicCategoryDTO[];
  items: PublicMenuItemDTO[];
}

export interface PublicMenuItemDetail {
  restaurant: PublicRestaurantDTO;
  category: PublicCategoryDTO;
  item: PublicMenuItemDTO;
}

export type PublicRestaurant = PublicRestaurantDTO;
export type PublicCategory = PublicCategoryDTO;
export type PublicMenuItem = PublicMenuItemDTO;

type PublicMenuQueryRow = {
  restaurant: PublicRestaurantDTO | string;
  categories: PublicCategoryDTO[] | string | null;
  items: PublicMenuItemDTO[] | string | null;
};

type PublicMenuItemQueryRow = {
  restaurant: PublicRestaurantDTO | string;
  category: PublicCategoryDTO | string;
  item: PublicMenuItemDTO | string;
};

function parseJsonColumn<T>(value: T | string): T {
  return typeof value === "string" ? (JSON.parse(value) as T) : value;
}

export async function getDefaultRestaurantSlug(): Promise<string> {
  const configuredSlug = process.env.DEFAULT_RESTAURANT_SLUG?.trim();
  if (configuredSlug) {
    const result = await db.execute<{ slug: string }>(sql`
      SELECT slug
      FROM restaurants
      WHERE is_active = true
      ORDER BY CASE WHEN slug = ${configuredSlug} THEN 0 ELSE 1 END, created_at ASC
      LIMIT 1
    `);
    return result.rows[0]?.slug ?? "khnomjeen-banrao";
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
      nameEn: sql<string | null>`to_jsonb(${restaurants})->>'name_en'`,
      description: restaurants.description,
      descriptionEn: sql<string | null>`to_jsonb(${restaurants})->>'description_en'`,
      logoUrl: restaurants.logoUrl,
      phone: restaurants.phone,
      address: restaurants.address,
      addressEn: sql<string | null>`to_jsonb(${restaurants})->>'address_en'`,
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
    nameEn: row.nameEn ?? null,
    description: row.description,
    descriptionEn: row.descriptionEn ?? null,
    logoUrl: row.logoUrl,
    phone: row.phone,
    address: row.address,
    addressEn: row.addressEn ?? null,
    currencySymbol: row.currencySymbol ?? "฿",
  };
}

export async function getPublicMenuBySlug(
  slug: string,
): Promise<PublicMenuPayload | null> {
  const result = await db.execute<PublicMenuQueryRow>(sql`
    WITH target_restaurant AS (
      SELECT
        r.id,
        r.slug,
        r.name,
        to_jsonb(r)->>'name_en' AS name_en,
        r.description,
        to_jsonb(r)->>'description_en' AS description_en,
        r.logo_url,
        r.phone,
        r.address,
        to_jsonb(r)->>'address_en' AS address_en,
        COALESCE(rs.currency_symbol, '฿') AS currency_symbol
      FROM restaurants r
      LEFT JOIN restaurant_settings rs
        ON rs.restaurant_id = r.id
      WHERE r.slug = ${slug}
        AND r.is_active = true
      LIMIT 1
    ),
    active_categories AS (
      SELECT
        c.id,
        c.name,
        to_jsonb(c)->>'name_en' AS name_en,
        c.description,
        to_jsonb(c)->>'description_en' AS description_en,
        c.sort_order,
        c.created_at
      FROM categories c
      INNER JOIN target_restaurant tr
        ON tr.id = c.restaurant_id
      WHERE c.is_active = true
    ),
    active_items AS (
      SELECT
        mi.id,
        mi.restaurant_id,
        mi.category_id,
        mi.name,
        to_jsonb(mi)->>'name_en' AS name_en,
        mi.description,
        to_jsonb(mi)->>'description_en' AS description_en,
        mi.image_url,
        mi.base_price,
        mi.is_available,
        mi.sort_order,
        mi.created_at
      FROM menu_items mi
      INNER JOIN target_restaurant tr
        ON tr.id = mi.restaurant_id
      INNER JOIN active_categories ac
        ON ac.id = mi.category_id
    ),
    option_values_agg AS (
      SELECT
        mov.option_id,
        json_agg(
          json_build_object(
            'id', mov.id,
            'optionId', mov.option_id,
            'name', mov.name,
            'nameEn', to_jsonb(mov)->>'name_en',
            'priceDelta', mov.price_delta::double precision,
            'isDefault', mov.is_default,
            'isAvailable', mov.is_available,
            'sortOrder', mov.sort_order
          )
          ORDER BY mov.sort_order ASC, mov.created_at ASC
        ) AS values_json
      FROM menu_option_values mov
      INNER JOIN menu_options mo
        ON mo.id = mov.option_id
      INNER JOIN active_items ai
        ON ai.id = mo.menu_item_id
      WHERE mov.is_available = true
      GROUP BY mov.option_id
    ),
    options_agg AS (
      SELECT
        mo.menu_item_id,
        json_agg(
          json_build_object(
            'id', mo.id,
            'menuItemId', mo.menu_item_id,
            'name', mo.name,
            'nameEn', to_jsonb(mo)->>'name_en',
            'optionType', mo.option_type,
            'selectionType', mo.selection_type,
            'isRequired', mo.is_required,
            'minSelect', mo.min_select,
            'maxSelect', mo.max_select,
            'sortOrder', mo.sort_order,
            'values', ova.values_json
          )
          ORDER BY mo.sort_order ASC, mo.created_at ASC
        ) AS options_json
      FROM menu_options mo
      INNER JOIN option_values_agg ova
        ON ova.option_id = mo.id
      GROUP BY mo.menu_item_id
    )
    SELECT
      json_build_object(
        'id', tr.id,
        'slug', tr.slug,
        'name', tr.name,
        'nameEn', tr.name_en,
        'description', tr.description,
        'descriptionEn', tr.description_en,
        'logoUrl', tr.logo_url,
        'phone', tr.phone,
        'address', tr.address,
        'addressEn', tr.address_en,
        'currencySymbol', tr.currency_symbol
      ) AS restaurant,
      COALESCE(
        (
          SELECT json_agg(
            json_build_object(
              'id', ac.id,
              'name', ac.name,
              'nameEn', ac.name_en,
              'description', ac.description,
              'descriptionEn', ac.description_en,
              'sortOrder', ac.sort_order
            )
            ORDER BY ac.sort_order ASC, ac.created_at ASC
          )
          FROM active_categories ac
        ),
        '[]'::json
      ) AS categories,
      COALESCE(
        (
          SELECT json_agg(
            json_build_object(
              'id', ai.id,
              'restaurantId', ai.restaurant_id,
              'categoryId', ai.category_id,
              'name', ai.name,
              'nameEn', ai.name_en,
              'description', ai.description,
              'descriptionEn', ai.description_en,
              'imageUrl', ai.image_url,
              'basePrice', ai.base_price::double precision,
              'isAvailable', ai.is_available,
              'sortOrder', ai.sort_order,
              'options', COALESCE(oa.options_json, '[]'::json)
            )
            ORDER BY ai.sort_order ASC, ai.created_at ASC
          )
          FROM active_items ai
          LEFT JOIN options_agg oa
            ON oa.menu_item_id = ai.id
        ),
        '[]'::json
      ) AS items
    FROM target_restaurant tr
  `);

  const row = result.rows[0];
  if (!row) return null;

  return {
    restaurant: parseJsonColumn<PublicRestaurantDTO>(row.restaurant),
    categories: row.categories
      ? parseJsonColumn<PublicCategoryDTO[]>(row.categories)
      : [],
    items: row.items ? parseJsonColumn<PublicMenuItemDTO[]>(row.items) : [],
  };
}

export async function getPublicMenuItemById(
  slug: string,
  itemId: string,
): Promise<PublicMenuItemDetail | null> {
  if (!UUID_REGEX.test(itemId)) return null;

  const result = await db.execute<PublicMenuItemQueryRow>(sql`
    WITH target_item AS (
      SELECT
        r.id AS restaurant_id,
        r.slug AS restaurant_slug,
        r.name AS restaurant_name,
        to_jsonb(r)->>'name_en' AS restaurant_name_en,
        r.description AS restaurant_description,
        to_jsonb(r)->>'description_en' AS restaurant_description_en,
        r.logo_url AS restaurant_logo_url,
        r.phone AS restaurant_phone,
        r.address AS restaurant_address,
        to_jsonb(r)->>'address_en' AS restaurant_address_en,
        COALESCE(rs.currency_symbol, '฿') AS currency_symbol,
        c.id AS category_id,
        c.name AS category_name,
        to_jsonb(c)->>'name_en' AS category_name_en,
        c.description AS category_description,
        to_jsonb(c)->>'description_en' AS category_description_en,
        c.sort_order AS category_sort_order,
        mi.id AS item_id,
        mi.name AS item_name,
        to_jsonb(mi)->>'name_en' AS item_name_en,
        mi.description AS item_description,
        to_jsonb(mi)->>'description_en' AS item_description_en,
        mi.image_url AS item_image_url,
        mi.base_price AS item_base_price,
        mi.is_available AS item_is_available,
        mi.sort_order AS item_sort_order
      FROM restaurants r
      LEFT JOIN restaurant_settings rs
        ON rs.restaurant_id = r.id
      INNER JOIN menu_items mi
        ON mi.restaurant_id = r.id
        AND mi.id = ${itemId}::uuid
      INNER JOIN categories c
        ON c.id = mi.category_id
        AND c.restaurant_id = r.id
        AND c.is_active = true
      WHERE r.slug = ${slug}
        AND r.is_active = true
      LIMIT 1
    ),
    option_values_agg AS (
      SELECT
        mov.option_id,
        json_agg(
          json_build_object(
            'id', mov.id,
            'optionId', mov.option_id,
            'name', mov.name,
            'nameEn', to_jsonb(mov)->>'name_en',
            'priceDelta', mov.price_delta::double precision,
            'isDefault', mov.is_default,
            'isAvailable', mov.is_available,
            'sortOrder', mov.sort_order
          )
          ORDER BY mov.sort_order ASC, mov.created_at ASC
        ) AS values_json
      FROM menu_option_values mov
      INNER JOIN menu_options mo
        ON mo.id = mov.option_id
      INNER JOIN target_item ti
        ON ti.item_id = mo.menu_item_id
      WHERE mov.is_available = true
      GROUP BY mov.option_id
    ),
    options_agg AS (
      SELECT
        mo.menu_item_id,
        json_agg(
          json_build_object(
            'id', mo.id,
            'menuItemId', mo.menu_item_id,
            'name', mo.name,
            'nameEn', to_jsonb(mo)->>'name_en',
            'optionType', mo.option_type,
            'selectionType', mo.selection_type,
            'isRequired', mo.is_required,
            'minSelect', mo.min_select,
            'maxSelect', mo.max_select,
            'sortOrder', mo.sort_order,
            'values', ova.values_json
          )
          ORDER BY mo.sort_order ASC, mo.created_at ASC
        ) AS options_json
      FROM menu_options mo
      INNER JOIN option_values_agg ova
        ON ova.option_id = mo.id
      GROUP BY mo.menu_item_id
    )
    SELECT
      json_build_object(
        'id', ti.restaurant_id,
        'slug', ti.restaurant_slug,
        'name', ti.restaurant_name,
        'nameEn', ti.restaurant_name_en,
        'description', ti.restaurant_description,
        'descriptionEn', ti.restaurant_description_en,
        'logoUrl', ti.restaurant_logo_url,
        'phone', ti.restaurant_phone,
        'address', ti.restaurant_address,
        'addressEn', ti.restaurant_address_en,
        'currencySymbol', ti.currency_symbol
      ) AS restaurant,
      json_build_object(
        'id', ti.category_id,
        'name', ti.category_name,
        'nameEn', ti.category_name_en,
        'description', ti.category_description,
        'descriptionEn', ti.category_description_en,
        'sortOrder', ti.category_sort_order
      ) AS category,
      json_build_object(
        'id', ti.item_id,
        'restaurantId', ti.restaurant_id,
        'categoryId', ti.category_id,
        'name', ti.item_name,
        'nameEn', ti.item_name_en,
        'description', ti.item_description,
        'descriptionEn', ti.item_description_en,
        'imageUrl', ti.item_image_url,
        'basePrice', ti.item_base_price::double precision,
        'isAvailable', ti.item_is_available,
        'sortOrder', ti.item_sort_order,
        'options', COALESCE(oa.options_json, '[]'::json)
      ) AS item
    FROM target_item ti
    LEFT JOIN options_agg oa
      ON oa.menu_item_id = ti.item_id
  `);

  const row = result.rows[0];
  if (!row) return null;

  return {
    restaurant: parseJsonColumn<PublicRestaurantDTO>(row.restaurant),
    category: parseJsonColumn<PublicCategoryDTO>(row.category),
    item: parseJsonColumn<PublicMenuItemDTO>(row.item),
  };
}

const fetchDefaultRestaurantSlug = () => getDefaultRestaurantSlug();
const fetchPublicMenuBySlug = (targetSlug: string) =>
  getPublicMenuBySlug(targetSlug);

export const getCachedDefaultRestaurantSlug = cache(
  async (): Promise<string> => {
    const envSlug = process.env.DEFAULT_RESTAURANT_SLUG?.trim();
    if (envSlug) {
      return envSlug;
    }
    const loadDefaultSlug = cachedQuery(
      fetchDefaultRestaurantSlug,
      ["default-restaurant-slug"],
      {
        tags: [DEFAULT_SLUG_TAG],
        revalidate: PUBLIC_MENU_REVALIDATE_SECONDS,
      },
    );
    return loadDefaultSlug();
  },
);

export const getCachedPublicMenuBySlug = cache(
  async (slug: string): Promise<PublicMenuPayload | null> => {
    const loadMenu = cachedQuery(fetchPublicMenuBySlug, ["public-menu", slug], {
      tags: [menuTag(slug), restaurantTag(slug)],
      revalidate: PUBLIC_MENU_REVALIDATE_SECONDS,
    });
    return loadMenu(slug);
  },
);

export const getCachedPublicRestaurantBySlug = cache(
  async (slug: string): Promise<PublicRestaurantDTO | null> => {
    const menu = await getCachedPublicMenuBySlug(slug);
    return menu?.restaurant ?? null;
  },
);

export const getCachedPublicMenuItemById = cache(
  async (
    slug: string,
    itemId: string,
  ): Promise<PublicMenuItemDetail | null> => {
    if (!UUID_REGEX.test(itemId)) return null;
    const menu = await getCachedPublicMenuBySlug(slug);
    if (!menu) return null;

    const item = menu.items.find((entry) => entry.id === itemId);
    if (!item) return null;

    const category = menu.categories.find(
      (entry) => entry.id === item.categoryId,
    );
    if (!category) return null;

    return {
      restaurant: menu.restaurant,
      category,
      item,
    };
  },
);
