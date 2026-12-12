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
  CUSTOMER_LANG_STORAGE_KEY,
  normalizeLocale,
  type CustomerLocale,
} from "@/lib/i18n";

interface LanguageContextValue {
  locale: CustomerLocale;
  setLocale: (next: CustomerLocale) => void;
  toggleLocale: () => void;
  hydrated: boolean;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<CustomerLocale>("th");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const params = new URLSearchParams(window.location.search);
        const urlLang = params.get("lang");
        if (urlLang && (urlLang.toLowerCase().startsWith("en") || urlLang.toLowerCase().startsWith("th"))) {
          const normalized = normalizeLocale(urlLang);
          setLocaleState(normalized);
          window.localStorage.setItem(CUSTOMER_LANG_STORAGE_KEY, normalized);
        } else {
          const saved = window.localStorage.getItem(CUSTOMER_LANG_STORAGE_KEY);
          if (saved) {
            setLocaleState(normalizeLocale(saved));
          }
        }
      } catch {
        // Ignore storage access errors
      } finally {
        if (!cancelled) {
          setHydrated(true);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: CustomerLocale) => {
    const normalized = normalizeLocale(next);
    setLocaleState(normalized);
    try {
      window.localStorage.setItem(CUSTOMER_LANG_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: CustomerLocale = prev === "th" ? "en" : "th";
      try {
        window.localStorage.setItem(CUSTOMER_LANG_STORAGE_KEY, next);
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      hydrated,
    }),
    [locale, setLocale, toggleLocale, hydrated],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return ctx;
}

export function useOptionalLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (ctx) return ctx;
  return {
    locale: "th",
    setLocale: () => {},
    toggleLocale: () => {},
    hydrated: true,
  };
}
