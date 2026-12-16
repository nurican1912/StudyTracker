import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import tr from "../locales/tr.json";
import en from "../locales/en.json";

export type Locale = "tr" | "en";

const dicts: Record<Locale, Record<string, string>> = { tr, en };

export function detectLocale(lang: string): Locale {
  return lang.toLowerCase().startsWith("tr") ? "tr" : "en";
}

export function translate(locale: Locale, key: string, vars?: Record<string, string>): string {
  const text = dicts[locale][key];
  if (text === undefined) return key;
  return vars ? text.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m) : text;
}

type I18n = { locale: Locale; t: (key: string, vars?: Record<string, string>) => string };

const I18nContext = createContext<I18n>({
  locale: "en",
  t: (key, vars) => translate("en", key, vars),
});

export function I18nProvider({ children, locale }: { children: ReactNode; locale?: Locale }) {
  const active = locale ?? detectLocale(navigator.language);
  const value = useMemo<I18n>(
    () => ({ locale: active, t: (key, vars) => translate(active, key, vars) }),
    [active],
  );

  useEffect(() => {
    document.documentElement.lang = active;
    // Tray labels live in Rust; tell it the language. Failure only leaves the tray in EN.
    invoke("set_locale", { lang: active }).catch(() => {});
  }, [active]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}
