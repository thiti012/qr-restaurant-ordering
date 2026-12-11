export type NumericInput = number | string;

export function toSatang(amount: NumericInput): number {
  const num = typeof amount === "string" ? Number.parseFloat(amount) : amount;
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid monetary amount: ${String(amount)}`);
  }
  return Math.round(num * 100);
}

export function fromSatang(satang: number): number {
  return Number((satang / 100).toFixed(2));
}

export function toDecimalString(satang: number): string {
  return (satang / 100).toFixed(2);
}

export function formatBaht(amount: NumericInput, symbol = "฿"): string {
  const satang = toSatang(amount);
  const value = satang / 100;
  const formatted = Number.isInteger(value)
    ? value.toLocaleString("th-TH")
    : value.toLocaleString("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  return `${symbol}${formatted}`;
}

export function calculateItemUnitPrice(
  basePrice: NumericInput,
  optionDeltas: NumericInput[],
): {
  basePriceSatang: number;
  optionsTotalSatang: number;
  unitPriceSatang: number;
  basePrice: number;
  optionsTotal: number;
  unitPrice: number;
} {
  const basePriceSatang = toSatang(basePrice);
  const optionsTotalSatang = optionDeltas.reduce<number>(
    (acc, delta) => acc + toSatang(delta),
    0,
  );
  const unitPriceSatang = basePriceSatang + optionsTotalSatang;
  return {
    basePriceSatang,
    optionsTotalSatang,
    unitPriceSatang,
    basePrice: fromSatang(basePriceSatang),
    optionsTotal: fromSatang(optionsTotalSatang),
    unitPrice: fromSatang(unitPriceSatang),
  };
}

export function calculateLineTotal(
  basePrice: NumericInput,
  optionDeltas: NumericInput[],
  quantity: number,
): {
  basePrice: number;
  optionsTotal: number;
  unitPrice: number;
  lineTotal: number;
  lineTotalSatang: number;
} {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error(`Quantity must be a positive integer, got ${quantity}`);
  }
  const unit = calculateItemUnitPrice(basePrice, optionDeltas);
  const lineTotalSatang = unit.unitPriceSatang * quantity;
  return {
    basePrice: unit.basePrice,
    optionsTotal: unit.optionsTotal,
    unitPrice: unit.unitPrice,
    lineTotal: fromSatang(lineTotalSatang),
    lineTotalSatang,
  };
}

export function calculateOrderTotal(
  lines: Array<{
    basePrice: NumericInput;
    optionDeltas: NumericInput[];
    quantity: number;
  }>,
): {
  subtotal: number;
  total: number;
  totalSatang: number;
} {
  const totalSatang = lines.reduce<number>((sum, line) => {
    return (
      sum +
      calculateLineTotal(line.basePrice, line.optionDeltas, line.quantity)
        .lineTotalSatang
    );
  }, 0);
  const total = fromSatang(totalSatang);
  return {
    subtotal: total,
    total,
    totalSatang,
  };
}
