import type {
  LineNotifyStatus,
  OptionType,
  OrderStatus,
} from "../../db/schema";

export interface OrderItemOptionDTO {
  id: string;
  optionId: string | null;
  optionValueId: string | null;
  optionNameSnapshot: string;
  optionTypeSnapshot: OptionType;
  valueNameSnapshot: string;
  priceDeltaSnapshot: number;
}

export interface OrderItemDTO {
  id: string;
  menuItemId: string | null;
  itemNameSnapshot: string;
  basePriceSnapshot: number;
  optionsTotalSnapshot: number;
  unitPriceSnapshot: number;
  quantity: number;
  lineTotal: number;
  specialInstructions: string | null;
  options: OrderItemOptionDTO[];
}

export interface OrderDTO {
  id: string;
  restaurantId: string;
  restaurantName?: string;
  restaurantSlug?: string;
  currencySymbol?: string;
  orderNumber: string;
  orderDate: string;
  publicToken: string;
  tableNumber: string | null;
  customerName: string | null;
  customerNote: string | null;
  status: OrderStatus;
  subtotalAmount: number;
  totalAmount: number;
  lineNotifyStatus: LineNotifyStatus;
  lineNotifyError: string | null;
  lineNotifyAttempts: number;
  lineNotifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDTO[];
}
