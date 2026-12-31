"use client";

import { useRouter } from "next/navigation";
import { createContext, Fragment, useCallback, useContext, useMemo, type ReactNode } from "react";

import { DEFAULT_LANG, LANG_COOKIE, pieces, template, type Lang, type Params } from "@/lib/i18n/core";
import { MESSAGES, translate, type Key } from "@/lib/i18n/messages";

export type { Key } from "@/lib/i18n/messages";
export type { Lang } from "@/lib/i18n/core";
export type T = (key: Key, params?: Params) => string;

export interface I18n {
  lang: Lang;
  t: T;
  /** Like `t`, with elements as values: rich("x", { n: <b>3</b> }, 3) (the last argument picks the plural). */
  rich: (key: Key, params: Record<string, ReactNode>, n?: number) => ReactNode;
}

const translators: Record<Lang, I18n> = { en: make("en"), it: make("it") };

function make(lang: Lang): I18n {
  return {
    lang,
    t: (key, params) => translate(lang, key, params),
    rich: (key, params, n) =>
      pieces(template(MESSAGES[key], lang, n ?? params.n)).map((part, i) => (
        <Fragment key={i}>{typeof part === "string" ? part : params[part.name]}</Fragment>
      )),
  };
}

const LangContext = createContext<Lang>(DEFAULT_LANG);

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useI18n(): I18n {
  return translators[useContext(LangContext)];
}

export function useT(): T {
  return useI18n().t;
}

/** Saves the language in this browser and renders the page again in it, keeping what is typed in the forms. */
export function useSetLang(): (lang: Lang) => void {
  const router = useRouter();
  return useCallback(
    (lang: Lang) => {
      document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
      router.refresh();
    },
    [router],
  );
}

/** Page title, "Devices | Janus". */
export function Title({ children }: { children: string }) {
  const title = useMemo(() => `${children} | Janus`, [children]);
  return <title>{title}</title>;
}
