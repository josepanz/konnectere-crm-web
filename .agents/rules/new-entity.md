<!-- konnectere:keep -->

# Cómo agregar una entidad nueva de punta a punta

Este repo y `konnectere-crm-bff` son el **ejemplo de referencia** del ecosistema: seguí estos pasos para cualquier
entidad de negocio (ej. `Quote`, `Invoice`, `Product`). Los nombres de abajo usan `Quote`/`quotes` como ejemplo.

## 1. BFF (`konnectere-crm-bff`)

1. **Modelo** en `prisma/schema.prisma`: `id` `uuidv7()`, `createdBy/updatedBy`, `createdAt/updatedAt`, `deletedAt`, `version Int @default(1)`.
   Índice GIN trigram (`gin_trgm_ops`) en el campo de búsqueda y un índice `[deletedAt, createdAt, id]` para el listado.
   `pnpm prisma migrate dev --name add_quote` (si pide reset por checksum, corregí el checksum, no resetees una DB compartida).
2. **Permisos** `crm:quotes.read` / `crm:quotes.write` (formato `modulo:recurso.accion`). Anotalos en el README del BFF y pedí
   que se agreguen al realm/roles del IdP (el realm de dev está en `konnectere-platform/compose/keycloak`).
3. **Módulo Nest** `src/quotes/`: `quote.dto.ts` (zod `strict()`; `update` con `version` opcional), `quotes.service.ts`
   (lecturas con `deletedAt: null`, `paginate()` con lista blanca de `sort`, escrituras con `updateMany({ where: { id, version } })`
   y `conflictOrNotFound`), `quotes.controller.ts` (`@RequirePermissions` por handler, `expectedVersion(headers, body.version)`),
   `quotes.module.ts` y registro en `AppModule`.
4. **Integraciones**: `await this.integrations.audit(ctx, 'crm.quote.create', { type: 'quote', id })` en cada escritura; la
   notificación sólo si el negocio lo pide (`integrations.notify`). Nunca deben lanzar.
5. **Tests e2e** en `test/e2e/` contra Postgres real: CRUD, 403 sin permiso, 409 con versión vieja, 428 sin versión, paginación y orden.

## 2. MFE (`konnectere-crm-web`)

1. **Tipos y cliente**: interfaz `Quote` en `src/api/types.ts`; `quotes: resource<Quote>(http, '/quotes')` en `src/api/client.ts`.
2. **Permisos**: constantes en `src/lib/permissions.ts` (`PERM.quotesRead/quotesWrite`).
3. **Formulario**: esquema zod y `toQuoteBody` en `src/forms/schemas.ts`; hoja `QuoteFormSheet` en `src/components/form-sheets.tsx`
   usando `EntityForm` (maneja errores 400/422 y el 409 con `ConflictDialog` + recarga).
4. **Pantalla**: `src/pages/quotes-page.tsx` con `useEntityList` + `EntityTable` (DataTable en modo servidor, cursor), acciones
   condicionadas con `usePermission(PERM.quotesWrite)`, `ConfirmDialog` para borrar y estados vacío/error de la UI.
5. **Ruta y navegación** en `src/module.tsx`: ruta relativa (`'quotes'`) envuelta en `guarded(PERM.quotesRead, …)` y un `NavItem`
   con `permission`. Agregá la ruta a `crmPaths` y el permiso a `permissions` del manifest (se exporta vía `ALL_PERMISSIONS`).
6. **i18n**: claves en `es` y en `en` de `src/i18n/messages.ts` (un test verifica que ambos catálogos tengan las mismas claves).
7. **MSW**: handlers del contrato REAL en `src/test/bff.ts` (incluí el 409 con `db.conflictOnce`) y tests de la pantalla:
   lista/búsqueda, alta con validación, 409 con diálogo y recarga, borrado, y **permisos que ocultan acciones**.
8. `pnpm lint && pnpm typecheck && pnpm test && pnpm build` y `node scripts/check-forbidden.mjs`.

## Reglas que no se discuten

- La UI sale de `@konnectere/ui`; colores sólo por tokens (`bg-primary`, `text-muted-foreground`...).
- Las rutas del manifest son **relativas** a `basePath`; el módulo nunca importa de otro MFE.
- El BFF valida todo otra vez: ocultar un botón no es seguridad.
