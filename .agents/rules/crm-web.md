<!-- konnectere:keep -->

# Reglas específicas del crm-web

- Es el **MFE de ejemplo** del ecosistema: mantené las pantallas genéricas (sin nombres de empresas reales) y legibles.
- Rutas del manifest siempre **relativas** a `basePath` (`/crm`); `crmPaths` guarda las absolutas.
- Acciones de escritura condicionadas con `usePermission(PERM.x)`; rutas con `RequireAuth` + `RequirePermission`.
- Toda edición exige `version` (concurrencia optimista); un 409 siempre pasa por `ConflictDialog`.
- El contrato del BFF vive en `src/api/types.ts` y en los handlers MSW de `src/test/bff.ts`; mantenelos sincronizados.
- Antes de commitear: `pnpm lint && pnpm typecheck && pnpm test && pnpm build` y `node scripts/check-forbidden.mjs`.
