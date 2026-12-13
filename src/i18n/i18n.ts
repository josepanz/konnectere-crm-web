import { crmMessages } from './messages';

export const DEFAULT_LOCALE = 'es';

let currentLocale = DEFAULT_LOCALE;

/** Fija el locale que recibe `init(ctx)` (`ctx.i18n.locale`); lo usan la navegación del manifest y los formateadores sueltos. */
export function setLocale(locale: string | undefined): void {
  currentLocale = locale ?? DEFAULT_LOCALE;
}

export function currentLocaleTag(): string {
  return currentLocale;
}

/**
 * Texto del catálogo `crm` fuera de React (la navegación del manifest se arma antes del render).
 * Cae en `es` si el idioma no tiene catálogo. No aplica los overrides del operador.
 */
export function crmText(locale: string, key: string): string {
  const base = locale.toLowerCase().split('-')[0] ?? DEFAULT_LOCALE;
  const { messages } = crmMessages;
  return messages[locale]?.[key] ?? messages[base]?.[key] ?? messages[DEFAULT_LOCALE]?.[key] ?? key;
}
