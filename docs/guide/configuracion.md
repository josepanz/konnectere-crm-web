# Configuración

Este repo **no tiene configuración runtime propia**. Lo que sigue es todo lo que el código lee, verificado contra el repo.

## 1. Configuración runtime (`window.__KNX_ENV__`)

No aplica en este MFE. Buscado en `src/`, `dev/`, `vite*.ts` y `scripts/`: no hay ninguna lectura de `window.__KNX_ENV__`, ni de `public/config/env.js`, ni de `docker/18-knx-config.envsh` (esos artefactos viven en el host, `konnectere-shell`).

El MFE recibe su configuración en **tiempo de ejecución** por el contrato `init(ctx)` de `crmModule` (`src/module.tsx`). Lo que usa:

| Campo de `ctx`     | Uso en el CRM                                                                                                          | Default si falta                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `ctx.http`         | `setModuleHttp(ctx.http)`: cliente HTTP con cookie de sesión y CSRF. Todas las llamadas al BFF pasan por él.           | Si `init` no corrió, `/api/crm/v1` con `fetch` y `credentials: include` |
| `ctx.i18n?.locale` | `setLocale(locale)`: idioma de la navegación del manifest (`crmText`). Los componentes usan el `I18nProvider` de `ui`. | `es`                                                                    |

Idioma de la navegación: el manifest se crea al importar el módulo con las etiquetas en `es` (`DEFAULT_LOCALE`); `init(ctx)` vuelve a construir `crmModule.navigation` con `crmText(ctx.i18n.locale, 'nav.*')` (catálogo `crm`, sin overrides del operador), así que el menú sigue el idioma del host.

El `ctx.env` no lo usa el CRM.

## 2. Variables de build (Vite)

| Nombre                | Dónde se define                                                       | Valor                                     | Efecto                                                           |
| --------------------- | --------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------- |
| `__CRM_WEB_VERSION__` | `define` en `vite.config.ts` (lib) y `vite.remote.config.ts` (remote) | `version` de `package.json` (JSON string) | Versión que lee `defineModule({ version })` en `src/module.tsx`. |
| `__CRM_WEB_VERSION__` | `define` en `vite.dev.config.ts`                                      | Fijo: `0.0.0-dev`                         | Versión en desarrollo standalone.                                |
| `CRM_BFF_URL`         | `process.env` en `vite.dev.config.ts`                                 | Default `http://localhost:3003`           | Destino del proxy `/api/crm` en `pnpm dev`.                      |
| `AUTH_BFF_URL`        | `process.env` en `vite.dev.config.ts`                                 | Default `http://localhost:3001`           | Destino del proxy `/api/auth` en `pnpm dev`.                     |

Ejemplo, con el BFF de CRM en otro puerto:

```bash
CRM_BFF_URL=http://localhost:4003 AUTH_BFF_URL=http://localhost:4001 pnpm dev
```

Valores fijos (no configurables, están en el código):

| Qué                               | Valor                                                   | Dónde                                                  |
| --------------------------------- | ------------------------------------------------------- | ------------------------------------------------------ |
| Puerto del dev standalone         | `5173`                                                  | `vite.dev.config.ts`                                   |
| Base del BFF (`moduleId: crm`)    | `/api/crm/v1`                                           | `src/api/client.ts` (`DEFAULT_CRM_BASE_URL`)           |
| Tamaño de página                  | `25` (`PAGE_SIZE`; actividades también 25; detalles 50) | `src/api/hooks.ts`, `src/components/entity-detail.tsx` |
| Debounce de búsqueda              | `300` ms                                                | `useDebouncedValue` en `src/api/hooks.ts`              |
| Activación del arrastre (puntero) | `6` px                                                  | `kanban-board.tsx`, `pipelines-page.tsx`               |
| Umbral de cobertura de tests      | `80 %` de líneas                                        | `vite.config.ts` (`test.coverage.thresholds`)          |
| Idioma por defecto                | `es` (`DEFAULT_LOCALE`)                                 | `src/i18n/i18n.ts`                                     |
| Ruta base del módulo              | `/crm`                                                  | `src/lib/paths.ts`                                     |

La sesión no se configura aquí: la resuelve `@konnectere/auth-web` (`GET /api/auth/v1/session`).

## 3. Variables de build de la librería y del remote

- `pnpm build` (`vite build` en modo lib, `preserveModules`, salida `dist/`) y `pnpm build:types` (`tsc -p tsconfig.build.json`).
- `pnpm build:remote` (`vite.remote.config.ts`): salida `dist-remote/`, con `remoteEntry.js`, nombre de federación `konnectere_crm`, expone `./module`. Ver [implementacion.md](./implementacion.md#module-federation-en-runtime).
- Dependencias compartidas singleton en el remote: `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@konnectere/ui`, `@konnectere/contracts`, `@konnectere/auth-web`.
- Las dependencias de `package.json` (`dependencies` y `peerDependencies`) son externas en el build de librería, así que no se empaquetan.

## 4. Variables de instalación

| Nombre                                        | Uso                                                                                                       | Ejemplo                                                                           |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `npm_config_//npm.pkg.github.com/:_authToken` | Token para instalar `@konnectere/*` desde GitHub Packages. Se pasa por entorno, nunca se escribe a disco. | `env "npm_config_//npm.pkg.github.com/:_authToken=$(gh auth token)" pnpm install` |

`.npmrc` del repo sólo fija el registro del scope: `@konnectere:registry=https://npm.pkg.github.com`.

Versiones requeridas: Node `>=24` (`engines` y `.nvmrc` = `24`), `pnpm@12.29.0` (`packageManager`).

## 5. Variables de CI (no son runtime)

`scripts/mfe/notify.mjs`, invocado por `.github/workflows/mfe-notify.yml` y `.gitlab/ci/mfe-notify.yml`, lee estas variables para avisar al shell que el MFE cambió. No tienen default; las inyecta el pipeline.

| Variable                | Descripción                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `GITHUB_REPOSITORY`     | Repo del MFE (GitHub).                                                                    |
| `CI_PROJECT_ID`         | Proyecto del MFE (GitLab).                                                                |
| `CI_API_V4_URL`         | API de GitLab (sólo GitLab).                                                              |
| `CI_COMMIT_BRANCH`      | Rama del commit (GitLab).                                                                 |
| `CI_COMMIT_SHA`         | SHA del commit (GitLab).                                                                  |
| `CI_COMMIT_MESSAGE`     | Mensaje del commit (GitLab).                                                              |
| `MFE_BUMP_TOKEN`        | Token de la API de GitLab (cabecera `PRIVATE-TOKEN`) para disparar el pipeline del shell. |
| `MFE_SHELL_REPO`        | Repo del shell que recibe el aviso (GitHub).                                              |
| `MFE_SHELL_PROJECT`     | Proyecto del shell donde se crea el pipeline (GitLab).                                    |
| `MFE_SHELL_REF`         | Rama del shell para el pipeline (default `develop`).                                      |
| `MFE_RELEASED`          | `true` si el paso de release publicó una versión.                                         |
| `MFE_MODE`              | Fuerza el modo del aviso; si está, no se analizan los textos del commit o MR.             |
| `MFE_VERSION`           | Versión publicada del MFE.                                                                |
| `MFE_BRANCH`, `MFE_SHA` | Rama y SHA del MFE (GitHub).                                                              |

Los archivos `.gitleaks.toml`, `.trivyignore` y `.jscpd.json` son configuración de escáneres de CI, no variables de entorno.
