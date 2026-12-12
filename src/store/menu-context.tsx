"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { PublicMenuPayload } from "@/lib/menu-queries";

interface MenuCatalogContextValue {
  menu: PublicMenuPayload;
  refreshMenu: () => Promise<void>;
}

const MenuCatalogContext = createContext<MenuCatalogContextValue | null>(null);

const VISIBILITY_REFRESH_THROTTLE_MS = 15_000;

export function MenuCatalogProvider({
  initialMenu,
  children,
}: {
  initialMenu: PublicMenuPayload;
  children: React.ReactNode;
}) {
  const [menu, setMenu] = useState<PublicMenuPayload>(initialMenu);
  const lastFetchedRef = useRef<number>(0);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const slug = initialMenu.restaurant.slug;

  const refreshMenu = useCallback(async () => {
    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const promise = (async () => {
      try {
        const res = await fetch(
          `/api/public/${encodeURIComponent(slug)}/menu`,
          { cache: "no-store" },
        );
        if (!res.ok) return;
        const next = (await res.json()) as PublicMenuPayload;
        if (next?.restaurant?.id) {
          lastFetchedRef.current = Date.now();
          setMenu(next);
        }
      } catch {
        // Keep current cached menu if background refresh fails
      } finally {
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = promise;
    return promise;
  }, [slug]);

  useEffect(() => {
    if (lastFetchedRef.current === 0) {
      lastFetchedRef.current = Date.now();
    }

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastFetchedRef.current < VISIBILITY_REFRESH_THROTTLE_MS) {
        return;
      }
      void refreshMenu();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshMenu]);

  return (
    <MenuCatalogContext.Provider value={{ menu, refreshMenu }}>
      {children}
    </MenuCatalogContext.Provider>
  );
}

export function useMenuCatalog(): MenuCatalogContextValue | null {
  return useContext(MenuCatalogContext);
}

export function useRequiredMenuCatalog(): MenuCatalogContextValue {
  const ctx = useContext(MenuCatalogContext);
  if (!ctx) {
    throw new Error(
      "useRequiredMenuCatalog must be used inside MenuCatalogProvider",
    );
  }
  return ctx;
}
