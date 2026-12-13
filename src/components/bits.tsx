import { Badge } from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { crmKey, useCrm } from '../api/hooks';
import { useFormat } from '../i18n/use-format';
import type { Money, TagRef } from '../api/types';
import type { Option } from './entity-form';

export function TagBadges({ tags }: { tags: readonly TagRef[] }) {
  if (tags.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <Badge key={tag.id} variant="secondary">
          {tag.name}
        </Badge>
      ))}
    </span>
  );
}

/** Lista de montos por moneda (los KPIs no convierten entre monedas). */
export function MoneyList({ amounts, empty = '—' }: { amounts: readonly Money[]; empty?: string }) {
  const fmt = useFormat();
  if (amounts.length === 0) return <span>{empty}</span>;
  return (
    <span className="flex flex-col">
      {amounts.map((m) => (
        <span key={m.currency}>{fmt.money(m.amount, m.currency)}</span>
      ))}
    </span>
  );
}

/**
 * Opciones (empresas o contactos) para los `Combobox` de los formularios. Límite conocido: sólo las primeras
 * `RELATION_OPTIONS_LIMIT` por nombre; el `Combobox` de `@konnectere/ui` filtra en cliente y no expone búsqueda
 * remota, así que registros fuera de ese tope no son elegibles (ver docs/guide/README.md).
 */
const RELATION_OPTIONS_LIMIT = 100;

export function useRelationOptions(kind: 'companies' | 'contacts', enabled = true): Option[] {
  const client = useCrm();
  const { data } = useQuery({
    queryKey: crmKey(kind, 'options'),
    enabled,
    queryFn: async (): Promise<{ id: string; name: string }[]> =>
      (
        await (kind === 'companies'
          ? client.companies.list({ limit: RELATION_OPTIONS_LIMIT, sort: 'name' })
          : client.contacts.list({ limit: RELATION_OPTIONS_LIMIT, sort: 'name' }))
      ).items,
  });
  return (data ?? []).map((item) => ({ value: item.id, label: item.name }));
}

export function useTagOptions(): Option[] {
  const client = useCrm();
  const { data } = useQuery({ queryKey: crmKey('tags'), queryFn: () => client.tags.list() });
  return (data ?? []).map((tag) => ({ value: tag.id, label: tag.name }));
}

/** Variante de `Badge` según el tipo de etapa del pipeline. */
export function stageBadgeVariant(kind: string): 'success' | 'destructive' | 'secondary' {
  if (kind === 'WON') return 'success';
  return kind === 'LOST' ? 'destructive' : 'secondary';
}
