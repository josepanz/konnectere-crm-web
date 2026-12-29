# konnectere-crm-web

[![CI](https://github.com/konnectere/konnectere-crm-web/actions/workflows/ci.yml/badge.svg)](https://github.com/konnectere/konnectere-crm-web/actions/workflows/ci.yml)
[![Release](https://github.com/konnectere/konnectere-crm-web/actions/workflows/release.yml/badge.svg)](https://github.com/konnectere/konnectere-crm-web/actions/workflows/release.yml)
![node](https://img.shields.io/badge/node-%3E%3D24-339933)
![license](https://img.shields.io/badge/license-MIT-blue)

> **English (short):** CRM micro frontend of the Konnectere platform and the **reference example** of a business module:
> dashboard with funnel, companies, contacts (server-mode tables, CSV import/export), company/contact detail tabs, deals
> kanban with accessible drag & drop plus table view, activities and configurable pipelines. Exports a
> `KonnectereModule` manifest (`crmModule`, id `crm`, basePath `/crm`). Private package published to GitHub Packages as
> `@konnectere/konnectere-crm-web`, consumed through the pnpm alias `@konnectere/crm-web`.

MFE de **CRM** de Konnectere (módulo de referencia). Habla con [`konnectere-crm-bff`](https://github.com/konnectere/konnectere-crm-bff)
(`/api/crm/v1`) con el `http` del `ModuleContext` (cookie `<prefijo>_sid` + CSRF `__Host-<prefijo>_csrf`, prefijo
`COOKIE_PREFIX` publicado por el shell). Es el **dominio de ejemplo**: mirá
[`.agents/rules/new-entity.md`](./.agents/rules/new-entity.md) para agregar una entidad de punta a punta.

```mermaid
flowchart LR
  Shell[shell / host] -->|import crmModule| MFE[crm-web]
  MFE -->|RequirePermission + usePermission| Auth[@konnectere/auth-web SessionProvider]
  MFE -->|ctx.http /api/crm/v1| BFF[crm-bff :3003]
  MFE -->|@konnectere/ui| UI[design system]
```

## Instalación y uso en el host

`.npmrc` y token como en el resto del ecosistema (ver [ADR 0006](https://github.com/konnectere/konnectere-platform/blob/master/docs/adr/0006-scope-npm-alias.md)):

```json
{
  "dependencies": {
    "@konnectere/crm-web": "npm:@konnectere/konnectere-crm-web@^1.0.0"
  }
}
```

```ts
import { crmModule } from '@konnectere/crm-web'; // alta en src/modules/registry.ts del shell
```

El host debe montar `QueryClientProvider`, `ThemeProvider` y el `SessionProvider` de `@konnectere/auth-web` (el módulo usa
`RequirePermission`/`usePermission` de ese paquete, declarado como peer). Con Tailwind 4:

```css
@source '../node_modules/@konnectere/crm-web/dist';
```

También se publica como **remote de Module Federation** (`pnpm build:remote` -> `dist-remote/remoteEntry.js`, expone `./module`).

## Manifest

| Campo             | Valor                                                                                                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`              | `crm`                                                                                                                                                                                                |
| `basePath`        | `/crm`                                                                                                                                                                                               |
| Rutas (relativas) | `` (panel), `companies`, `companies/:id`, `contacts`, `contacts/:id`, `deals`, `activities`, `settings/pipelines` (todas privadas, con `RequireAuth` + `RequirePermission`)                          |
| Navegación        | Panel (`crm:deals.read`), Empresas (`crm:companies.read`), Contactos (`crm:contacts.read`), Oportunidades (`crm:deals.read`), Actividades (`crm:activities.read`), Pipelines (`crm:pipelines.write`) |
| Permisos          | `crm:companies.read\|write`, `crm:contacts.read\|write`, `crm:deals.read\|write`, `crm:activities.read\|write`, `crm:pipelines.write`, `crm:import.write`                                            |

## Pantallas

- **Panel**: KPIs (abiertas, monto ponderado, ganadas del mes, vencidas) y **embudo** por etapa. El gráfico es CSS puro sobre los
  tokens de la UI (sin librería de charts): pesa cero, respeta marca y modo oscuro y es accesible como lista.
- **Empresas / Contactos**: `DataTable` en **modo servidor** (orden, búsqueda, filtros y paginación por cursor; el BFF no devuelve
  totales, así que "siguiente" se habilita sólo con `nextCursor`). Contactos: **importar CSV** con reporte de errores por fila y **exportar**.
- **Detalle de empresa/contacto**: tabs _Datos_, _Oportunidades_, _Actividades_ (completar inline) y _Línea de tiempo_ (incluye las actividades automáticas).
- **Oportunidades**: **kanban** por etapa con `@dnd-kit/core` 6 (puntero **y teclado**: Espacio levanta, flechas izquierda/derecha cambian de etapa, Espacio suelta, Esc cancela; anuncios para lectores de pantalla en es/en) más un selector "Mover a" como alternativa sin arrastre; vista **tabla** alternativa. El movimiento es optimista y se revierte ante error.
- **Actividades**: filtros pendientes / vencidas / hoy / próximas / completadas ("hoy" se calcula en la zona horaria del usuario).
- **Pipelines**: etapas **ordenables** (arrastre, teclado o botones subir/bajar), alta/edición/baja y pipeline por defecto.

## Concurrencia optimista

Las ediciones envían la `version` leída; el BFF responde **409** si otro usuario guardó antes. La UI muestra el diálogo
_"Otro usuario modificó este registro"_ y, al **Recargar**, vuelve a leer el registro y rehace el formulario con los datos actuales.

## Formatos e i18n

Textos en el namespace `crm` (**es** y **en**) con `useCrmT`; el idioma lo decide el `I18nProvider` de `@konnectere/ui` (≥ 1.1.0). Fechas y montos con `useI18n` (`useFormat`). Detalle en [docs/guide/i18n.md](docs/guide/i18n.md).

## Desarrollo

```bash
env "npm_config_//npm.pkg.github.com/:_authToken=$(gh auth token)" pnpm install
pnpm dev          # app standalone en :5173; proxy /api/crm -> :3003 y /api/auth -> :3001
```

Smoke real: compose del platform (`docker compose --profile infra --profile idp up -d`), `konnectere-auth-bff` (`.env.template`, :3001),
`konnectere-crm-bff` (`pnpm db:migrate && pnpm build && pnpm db:seed && pnpm dev`, :3003) y `pnpm dev` aquí; entrá en `/auth/login`.
El realm de dev ya define los permisos `crm:*` (ver README del BFF): `demo.admin` (`platform-admin`) accede a todo y `demo.viewer` (`crm-viewer`) sólo lee; un usuario con rol `crm-manager` también sirve, o un usuario local con rol de base de datos.

| Script                             | Qué hace                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `pnpm build`                       | Vite (ESM, `preserveModules`) + `.d.ts` con tsc                              |
| `pnpm build:remote`                | Remote de Module Federation                                                  |
| `pnpm lint` / `typecheck` / `test` | ESLint, `tsc --noEmit`, Vitest + MSW 3 con cobertura (umbral 80 % de líneas) |
| `pnpm verify`                      | Todo lo anterior + términos prohibidos                                       |

Los tests montan pantallas reales con `SessionProvider` de auth-web y un BFF simulado con **MSW 3** que respeta el contrato real
del `crm-bff` (`src/test/bff.ts`): kanban con teclado, 409, import con errores y permisos que ocultan acciones.

## Documentación técnica

- [Guía del CRM](./docs/guide/README.md): índice y resumen del módulo.
- [Pantallas y rutas](./docs/guide/pantallas.md): permisos, endpoints y estados de cada pantalla.
- [Configuración](./docs/guide/configuracion.md): `init(ctx)`, variables de build y de dev, defaults.
- [Implementación](./docs/guide/implementacion.md): dev con BFFs reales, integración al shell (npm y Module Federation) y CLI `mfe:*`.

## Releases

semantic-release: `master` = estable (`latest`), `qa` = `X.Y.Z-next.N` (dist-tag `next`), `develop` = `X.Y.Z-beta.N` (dist-tag `beta`).
