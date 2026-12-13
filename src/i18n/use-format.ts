import { useI18n } from '@konnectere/ui';
import { useMemo } from 'react';

export interface CrmFormat {
  /** Monto decimal (string del BFF) con moneda ISO 4217. Si la moneda es inválida, cae en `10.00 XX`. */
  money: (amount: string | number, currency: string) => string;
  date: (iso: string | null | undefined) => string;
  dateTime: (iso: string | null | undefined) => string;
}

/** Formateadores de fecha y número según el idioma activo de `useI18n`. */
export function useFormat(): CrmFormat {
  const { formatDate, formatNumber } = useI18n();
  return useMemo(
    () => ({
      money: (amount, currency) => {
        const value = typeof amount === 'number' ? amount : Number(amount);
        try {
          return formatNumber(value, { style: 'currency', currency });
        } catch {
          return `${value.toFixed(2)} ${currency}`;
        }
      },
      date: (iso) => (iso ? formatDate(iso, { dateStyle: 'medium' }) : ''),
      dateTime: (iso) => (iso ? formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' }) : ''),
    }),
    [formatDate, formatNumber],
  );
}
