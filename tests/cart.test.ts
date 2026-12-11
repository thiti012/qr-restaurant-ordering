import { describe, expect, it } from "vitest";
import {
  addOrMergeCartItem,
  buildCartLineKey,
  getCartLinePrices,
  getCartTotals,
  removeCartItem,
  updateCartItemQuantity,
  type CartLineItem,
} from "../src/lib/cart";

describe("shopping cart helpers", () => {
  const baseOptionA = {
    optionId: "opt-protein",
    optionName: "เลือกเนื้อสัตว์",
    optionType: "protein" as const,
    optionValueId: "val-pork",
    valueName: "หมูสับ + ซี่โครงหมูอ่อน",
    priceDelta: 0,
  };

  const baseOptionBeef = {
    optionId: "opt-protein",
    optionName: "เลือกเนื้อสัตว์",
    optionType: "protein" as const,
    optionValueId: "val-beef",
    valueName: "เนื้อน่องลายตุ๋น",
    priceDelta: 25,
  };

  const spiceMedium = {
    optionId: "opt-spice",
    optionName: "ระดับความเผ็ด",
    optionType: "spice" as const,
    optionValueId: "val-medium",
    valueName: "เผ็ดกลาง",
    priceDelta: 0,
  };

  const extraEgg = {
    optionId: "opt-addon",
    optionName: "เครื่องเคียง / เพิ่มเติม",
    optionType: "addon" as const,
    optionValueId: "val-egg",
    valueName: "ไข่ต้มยางมะตูม",
    priceDelta: 15,
  };

  it("keeps identical menu items with different customizations as separate cart lines", () => {
    let cart: CartLineItem[] = [];
    cart = addOrMergeCartItem(cart, {
      menuItemId: "item-1",
      itemName: "ขนมจีนน้ำเงี้ยว",
      imageUrl: null,
      basePrice: 60,
      quantity: 1,
      selectedOptions: [baseOptionA, spiceMedium],
      specialInstructions: "ไม่ใส่ผัก",
    });

    cart = addOrMergeCartItem(cart, {
      menuItemId: "item-1",
      itemName: "ขนมจีนน้ำเงี้ยว",
      imageUrl: null,
      basePrice: 60,
      quantity: 1,
      selectedOptions: [baseOptionBeef, spiceMedium, extraEgg],
      specialInstructions: "แยกน้ำแกง",
    });

    expect(cart).toHaveLength(2);
    expect(getCartTotals(cart)).toEqual({
      itemCount: 2,
      subtotal: 160, // 60 + (60 + 25 + 15)
      total: 160,
    });
  });

  it("merges quantities when exact same customization and instruction are added again", () => {
    let cart: CartLineItem[] = [];
    cart = addOrMergeCartItem(cart, {
      menuItemId: "item-1",
      itemName: "ขนมจีนน้ำเงี้ยว",
      imageUrl: null,
      basePrice: 60,
      quantity: 1,
      selectedOptions: [baseOptionBeef, spiceMedium],
      specialInstructions: "  ไม่ใส่ผัก  ",
    });

    cart = addOrMergeCartItem(cart, {
      menuItemId: "item-1",
      itemName: "ขนมจีนน้ำเงี้ยว",
      imageUrl: null,
      basePrice: 60,
      quantity: 2,
      selectedOptions: [spiceMedium, baseOptionBeef], // reversed order
      specialInstructions: "ไม่ใส่ผัก",
    });

    expect(cart).toHaveLength(1);
    expect(cart[0].quantity).toBe(3);
    expect(getCartLinePrices(cart[0]).lineTotal).toBe(255); // (60+25)*3
  });

  it("supports quantity adjustment and item removal", () => {
    const key = buildCartLineKey("item-1", [baseOptionA], "");
    let cart: CartLineItem[] = [
      {
        key,
        menuItemId: "item-1",
        itemName: "ขนมจีนน้ำเงี้ยว",
        imageUrl: null,
        basePrice: 60,
        quantity: 2,
        selectedOptions: [baseOptionA],
        specialInstructions: "",
      },
    ];

    cart = updateCartItemQuantity(cart, key, 4);
    expect(cart[0].quantity).toBe(4);
    expect(getCartTotals(cart).total).toBe(240);

    cart = updateCartItemQuantity(cart, key, 0);
    expect(cart).toHaveLength(0);

    cart = addOrMergeCartItem(cart, {
      menuItemId: "item-1",
      itemName: "ขนมจีนน้ำเงี้ยว",
      imageUrl: null,
      basePrice: 60,
      quantity: 1,
      selectedOptions: [baseOptionA],
      specialInstructions: "",
    });
    cart = removeCartItem(cart, cart[0].key);
    expect(cart).toHaveLength(0);
  });
});
