import { useT, type TFunction } from '@konnectere/ui';
import { crmMessages } from './messages';

/** Traductor del namespace `crm` (referencia `crmMessages` para que el catálogo se registre siempre). */
export function useCrmT(): TFunction {
  return useT(crmMessages.ns);
}
