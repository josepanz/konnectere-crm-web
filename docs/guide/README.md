# Guía del CRM (konnectere-crm-web)

Documentación técnica del MFE de CRM, extraída del código del repo (rutas, pantallas, clientes del BFF, tests y configuración de Vite). Cada afirmación apunta a un archivo real.

| Documento                                | Contenido                                                                                                                         |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| [pantallas.md](./pantallas.md)           | Cada ruta: permiso, qué muestra y qué acciones permite, endpoints del BFF y estados (carga, vacío, error, sin permiso).           |
| [configuracion.md](./configuracion.md)   | Configuración: `init(ctx)`, variables de build y de dev, valores por defecto, variables de instalación y de CI.                   |
| [implementacion.md](./implementacion.md) | Correr en dev (standalone con BFFs reales), calidad, integración al shell por npm y por Module Federation, CLI `mfe:*` y canales. |

## Resumen del módulo

- **Id:** `crm`. **Base path:** `/crm`. Export: `crmModule` (manifest `KonnectereModule`).
- **Pantallas:** Panel, Empresas (y detalle), Contactos (y detalle), Oportunidades (kanban y tabla), Actividades y Configuración de pipelines.
- **Permisos:** `crm:companies.*`, `crm:contacts.*`, `crm:deals.*`, `crm:activities.*`, `crm:pipelines.write`, `crm:import.write` (`src/lib/permissions.ts`).
- **BFF:** `konnectere-crm-bff`, base `/api/crm/v1`, con el `http` del `ModuleContext` (cookie de sesión y CSRF).
- **Idioma:** `es` por defecto y `en`; el locale llega en `ctx.i18n.locale`.
- **Remote:** `pnpm build:remote` genera `dist-remote/remoteEntry.js` con federación `konnectere_crm` (expone `./module`).

```mermaid
flowchart LR
  Shell[shell / host] -->|"import crmModule (build-time)"| MFE[crm-web]
  Shell -.->|"remoteEntry.js (MF runtime, opcional)"| MFE
  MFE -->|"ctx.http /api/crm/v1"| BFF[crm-bff]
  MFE -->|"RequireAuth + RequirePermission"| Auth["@konnectere/auth-web"]
  MFE -->|"componentes"| UI["@konnectere/ui"]
```

## Pruebas

- Vitest + MSW 3 (`src/test/bff.ts`): pantallas reales, kanban con teclado, 409, import con errores y permisos que ocultan acciones. Cobertura mínima de 80 % de líneas.
- Este repo **no tiene** suite Playwright: no hay pruebas e2e en el repo.

## Hallazgos conocidos

Detectados al leer el código para esta guía. Los de borrado silencioso, error del kanban, promesas de completar actividades y título del dev ya están corregidos y se documentan en `pantallas.md`.

1. **Navegación en un idioma fijo.** `src/module.tsx` calcula las etiquetas del menú con `messagesFor('es')` al cargar el módulo; con `ctx.i18n.locale = 'en'` el menú sigue en español.
2. **Estados vacíos durante carga o error en detalle.** `entity-detail.tsx`: las tabs Oportunidades y Actividades muestran el vacío mientras `data` es `undefined` (carga o error), sin `Skeleton` ni `ErrorState`.
3. **Combobox limitados a 100 registros.** `useRelationOptions` (`components/bits.tsx`) pide `limit: 100` sin paginar: empresas o contactos fuera de esas 100 no se pueden elegir en los formularios.
4. **Claves i18n sin uso.** `forbiddenTitle` y `forbiddenDescription` existen en `messages.ts` y `messages.en.ts` pero ningún componente las lee; el 403 lo muestra `@konnectere/auth-web`.
5. **Cliente sin uso.** `pipelines.remove` (`DELETE /pipelines/:id`) existe en `src/api/client.ts` pero ninguna pantalla lo usa, y el mock de tests no lo implementa.

## Para seguir leyendo

- Contrato del módulo y ADR de integración: `konnectere-platform`, `docs/adr/0002-contrato-konnectere-module.md`.
- Guía maestra del ecosistema: `konnectere-platform`, `docs/guia/guia-implementacion.md`.
