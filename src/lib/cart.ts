import { calculateLineTotal, calculateOrderTotal } from "./pricing";
import type { OptionType } from "../../db/schema";

export interface CartSelectedOption {
  optionId: string;
  optionName: string;
  optionNameEn?: string | null;
  optionType: OptionType;
  optionValueId: string;
  valueName: string;
  valueNameEn?: string | null;
  priceDelta: number;
}

export interface CartLineItem {
  key: string;
  menuItemId: string;
  itemName: string;
  itemNameEn?: string | null;
  imageUrl: string | null;
  basePrice: number;
  quantity: number;
  selectedOptions: CartSelectedOption[];
  specialInstructions: string;
}

export function normalizeSpecialInstructions(text: string | undefined): string {
  return (text ?? "").trim().replace(/\s+/g, " ");
}

export function buildCartLineKey(
  menuItemId: string,
  selectedOptions: Pick<CartSelectedOption, "optionValueId">[],
  specialInstructions?: string,
): string {
  const sortedValueIds = selectedOptions
    .map((o) => o.optionValueId)
    .slice()
    .sort();
  const normalizedNote = normalizeSpecialInstructions(specialInstructions);
  return JSON.stringify([menuItemId, sortedValueIds, normalizedNote]);
}

export function addOrMergeCartItem(
  items: CartLineItem[],
  incoming: Omit<CartLineItem, "key">,
): CartLineItem[] {
  const normalizedNote = normalizeSpecialInstructions(
    incoming.specialInstructions,
  );
  const key = buildCartLineKey(
    incoming.menuItemId,
    incoming.selectedOptions,
    normalizedNote,
  );
  const existingIdx = items.findIndex((item) => item.key === key);

  if (existingIdx >= 0) {
    return items.map((item, idx) =>
      idx === existingIdx
        ? { ...item, quantity: item.quantity + incoming.quantity }
        : item,
    );
  }

  return [
    ...items,
    {
      ...incoming,
      key,
      specialInstructions: normalizedNote,
    },
  ];
}

export function updateCartItemQuantity(
  items: CartLineItem[],
  key: string,
  quantity: number,
): CartLineItem[] {
  if (quantity <= 0) {
    return items.filter((item) => item.key !== key);
  }
  return items.map((item) =>
    item.key === key ? { ...item, quantity } : item,
  );
}

export function removeCartItem(
  items: CartLineItem[],
  key: string,
): CartLineItem[] {
  return items.filter((item) => item.key !== key);
}

export function getCartLinePrices(item: CartLineItem) {
  return calculateLineTotal(
    item.basePrice,
    item.selectedOptions.map((o) => o.priceDelta),
    item.quantity,
  );
}

export function getCartTotals(items: CartLineItem[]): {
  itemCount: number;
  subtotal: number;
  total: number;
} {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const { subtotal, total } = calculateOrderTotal(
    items.map((item) => ({
      basePrice: item.basePrice,
      optionDeltas: item.selectedOptions.map((o) => o.priceDelta),
      quantity: item.quantity,
    })),
  );
  return { itemCount, subtotal, total };
}
