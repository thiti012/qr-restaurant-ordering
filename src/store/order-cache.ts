import type { OrderDTO } from "@/lib/order-types";

const MAX_CACHED_ORDERS = 30;
const orderMemoryCache = new Map<string, OrderDTO>();

export function cacheOrder(order: OrderDTO): void {
  if (!order?.id) return;
  orderMemoryCache.set(order.id, order);
  if (orderMemoryCache.size > MAX_CACHED_ORDERS) {
    const oldestKey = orderMemoryCache.keys().next().value;
    if (oldestKey) {
      orderMemoryCache.delete(oldestKey);
    }
  }
}

export function cacheOrders(orders: OrderDTO[]): void {
  for (const order of orders) {
    cacheOrder(order);
  }
}

export function getCachedOrder(orderId: string): OrderDTO | null {
  return orderMemoryCache.get(orderId) ?? null;
}
