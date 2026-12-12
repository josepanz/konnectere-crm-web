import { createContext, useContext, type ReactNode } from 'react';
import { catalogs, es, type Messages } from './messages';

export const DEFAULT_LOCALE = 'es';

let currentLocale = DEFAULT_LOCALE;

/** Fija el locale global (lo llama `init(ctx)` con `ctx.i18n.locale`). */
export function setLocale(locale: string | undefined): void {
  currentLocale = locale ?? DEFAULT_LOCALE;
}

/** Mensajes del locale (acepta `es-PY`); cae en `es` si no hay catálogo. */
export function messagesFor(locale: string): Messages {
  const base = locale.toLowerCase().split('-')[0] ?? DEFAULT_LOCALE;
  return catalogs[base] ?? es;
}

const I18nContext = createContext<Messages | null>(null);

export function I18nProvider({ locale, children }: { locale: string; children: ReactNode }) {
  return <I18nContext.Provider value={messagesFor(locale)}>{children}</I18nContext.Provider>;
}

/** Mensajes activos: `I18nProvider` más cercano, o el locale global de `init`. */
export function useMessages(): Messages {
  return useContext(I18nContext) ?? messagesFor(currentLocale);
}

export function currentLocaleTag(): string {
  return currentLocale;
}
