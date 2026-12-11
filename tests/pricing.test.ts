import { describe, expect, it } from "vitest";
import {
  calculateItemUnitPrice,
  calculateLineTotal,
  calculateOrderTotal,
  formatBaht,
  fromSatang,
  toSatang,
} from "../src/lib/pricing";

describe("pricing helpers", () => {
  it("converts monetary inputs accurately using satang", () => {
    expect(toSatang("60.00")).toBe(6000);
    expect(toSatang(25.5)).toBe(2550);
    expect(fromSatang(8550)).toBe(85.5);
  });

  it("calculates unit price = base + customization costs + add-ons", () => {
    const unit = calculateItemUnitPrice("60.00", ["25.00", "0.00", "15.00"]);
    expect(unit.basePrice).toBe(60);
    expect(unit.optionsTotal).toBe(40);
    expect(unit.unitPrice).toBe(100);
  });

  it("calculates line total and order total without floating-point drift", () => {
    const line1 = calculateLineTotal("60.00", ["25.00", "15.00"], 2);
    expect(line1.unitPrice).toBe(100);
    expect(line1.lineTotal).toBe(200);

    const order = calculateOrderTotal([
      { basePrice: "60.00", optionDeltas: ["25.00", "15.00"], quantity: 2 },
      { basePrice: "35.00", optionDeltas: [], quantity: 1 },
      { basePrice: "15.50", optionDeltas: ["4.50"], quantity: 3 },
    ]);
    expect(order.subtotal).toBe(295);
    expect(order.total).toBe(295);
  });

  it("rejects non-positive quantities", () => {
    expect(() => calculateLineTotal("60.00", [], 0)).toThrow();
    expect(() => calculateLineTotal("60.00", [], -1)).toThrow();
  });

  it("formats Thai Baht cleanly", () => {
    expect(formatBaht(120)).toBe("฿120");
    expect(formatBaht("1250.50")).toBe("฿1,250.50");
  });
});
