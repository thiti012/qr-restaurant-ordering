"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  addOrMergeCartItem,
  getCartTotals,
  removeCartItem,
  updateCartItemQuantity,
  type CartLineItem,
} from "@/lib/cart";

export interface StoredCustomerOrder {
  orderId: string;
  publicToken: string;
  orderNumber: string;
  tableNumber: string | null;
  totalAmount: number;
  createdAt: string;
}

interface CartContextValue {
  slug: string;
  items: CartLineItem[];
  tableNumber: string;
  itemCount: number;
  subtotal: number;
  total: number;
  hydrated: boolean;
  addItem: (item: Omit<CartLineItem, "key">) => void;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  setTableNumber: (table: string) => void;
  recentOrders: StoredCustomerOrder[];
  saveRecentOrder: (order: StoredCustomerOrder) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({
  slug,
  children,
}: {
  slug: string;
  children: React.ReactNode;
}) {
  const [items, setItems] = useState<CartLineItem[]>([]);
  const [tableNumber, setTableNumberState] = useState<string>("");
  const [recentOrders, setRecentOrders] = useState<StoredCustomerOrder[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const cartStorageKey = `qr_cart_${slug}`;
  const tableStorageKey = `qr_table_${slug}`;
  const ordersStorageKey = `qr_orders_${slug}`;

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const savedCart = window.localStorage.getItem(cartStorageKey);
        if (savedCart) {
          const parsed = JSON.parse(savedCart);
          if (Array.isArray(parsed)) {
            setItems(parsed);
          }
        }

        const params = new URLSearchParams(window.location.search);
        const urlTable = params.get("table")?.trim();
        if (urlTable) {
          setTableNumberState(urlTable);
          window.localStorage.setItem(tableStorageKey, urlTable);
        } else {
          const savedTable = window.localStorage.getItem(tableStorageKey);
          if (savedTable) {
            setTableNumberState(savedTable);
          }
        }

        const savedOrders = window.localStorage.getItem(ordersStorageKey);
        if (savedOrders) {
          const parsedOrders = JSON.parse(savedOrders);
          if (Array.isArray(parsedOrders)) {
            setRecentOrders(parsedOrders);
          }
        }
      } catch {
        // Ignore malformed localStorage entries
      } finally {
        if (!cancelled) {
          setHydrated(true);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cartStorageKey, tableStorageKey, ordersStorageKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(cartStorageKey, JSON.stringify(items));
    } catch {
      // Ignore storage quota issues
    }
  }, [items, hydrated, cartStorageKey]);

  const setTableNumber = useCallback(
    (table: string) => {
      const cleaned = table.trim();
      setTableNumberState(cleaned);
      try {
        if (cleaned) {
          window.localStorage.setItem(tableStorageKey, cleaned);
        } else {
          window.localStorage.removeItem(tableStorageKey);
        }
      } catch {
        // Ignore
      }
    },
    [tableStorageKey],
  );

  const addItem = useCallback((incoming: Omit<CartLineItem, "key">) => {
    setItems((prev) => addOrMergeCartItem(prev, incoming));
  }, []);

  const updateQuantity = useCallback((key: string, quantity: number) => {
    setItems((prev) => updateCartItemQuantity(prev, key, quantity));
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => removeCartItem(prev, key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const saveRecentOrder = useCallback(
    (order: StoredCustomerOrder) => {
      setRecentOrders((prev) => {
        const filtered = prev.filter((o) => o.orderId !== order.orderId);
        const next = [order, ...filtered].slice(0, 20);
        try {
          window.localStorage.setItem(ordersStorageKey, JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
    },
    [ordersStorageKey],
  );

  const totals = useMemo(() => getCartTotals(items), [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      slug,
      items,
      tableNumber,
      itemCount: totals.itemCount,
      subtotal: totals.subtotal,
      total: totals.total,
      hydrated,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      setTableNumber,
      recentOrders,
      saveRecentOrder,
    }),
    [
      slug,
      items,
      tableNumber,
      totals,
      hydrated,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      setTableNumber,
      recentOrders,
      saveRecentOrder,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
