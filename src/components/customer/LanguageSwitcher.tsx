"use client";

import { Globe } from "lucide-react";
import { CUSTOMER_TEXT } from "@/lib/i18n";
import { useLanguage } from "@/store/language-context";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale } = useLanguage();
  const t = CUSTOMER_TEXT[locale];

  return (
    <div
      data-testid="language-switcher"
      role="group"
      aria-label={t.languageSwitchAria}
      className={`inline-flex shrink-0 items-center rounded-full border border-[#e8ded1] bg-white p-0.5 shadow-[0_1px_3px_rgba(31,26,23,0.04)] ${
        compact ? "h-9" : "h-10"
      }`}
    >
      <Globe
        className="ml-1.5 mr-1 hidden h-3.5 w-3.5 text-[#685d54] sm:inline-block"
        aria-hidden="true"
      />
      <button
        type="button"
        data-testid="lang-btn-th"
        aria-pressed={locale === "th"}
        onClick={() => setLocale("th")}
        className={`rounded-full px-2.5 py-1 text-[11px] font-bold leading-none transition active:scale-[0.96] ${
          compact ? "h-7" : "h-8"
        } ${
          locale === "th"
            ? "bg-[#c84b31] text-white shadow-sm"
            : "text-[#685d54] hover:text-[#1f1a17]"
        }`}
      >
        TH
      </button>
      <button
        type="button"
        data-testid="lang-btn-en"
        aria-pressed={locale === "en"}
        onClick={() => setLocale("en")}
        className={`rounded-full px-2.5 py-1 text-[11px] font-bold leading-none transition active:scale-[0.96] ${
          compact ? "h-7" : "h-8"
        } ${
          locale === "en"
            ? "bg-[#c84b31] text-white shadow-sm"
            : "text-[#685d54] hover:text-[#1f1a17]"
        }`}
      >
        EN
      </button>
    </div>
  );
}
