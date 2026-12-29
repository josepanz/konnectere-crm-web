# Implementación: correr, integrar y publicar el CRM

Paso a paso para trabajar con `konnectere-crm-web`: correrlo en local (standalone con BFFs reales), integrarlo en el shell y publicarlo como remote.

Requisitos: Node `>=24`, `pnpm` 12.29.0 (`packageManager`), `gh` autenticado (para el token de GitHub Packages). No hace falta Docker para el MFE; sí para el stack del platform (ver abajo).

## 1. Instalar

```bash
env "npm_config_//npm.pkg.github.com/:_authToken=$(gh auth token)" pnpm install
```

El token viaja sólo en el entorno del proceso. No lo escribas en `.npmrc` ni en ningún archivo.

## 2. Correr en dev

### 2.1 Modo standalone con BFFs reales

No hay modo "mock" en `pnpm dev`. El standalone (`vite.dev.config.ts`, raíz `dev/`) monta el módulo en un host mínimo y **proxea** las llamadas a los BFFs reales:

| Ruta del navegador | Destino por defecto                | Variable para cambiarlo |
| ------------------ | ---------------------------------- | ----------------------- |
| `/api/crm/*`       | `http://localhost:3003` (crm-bff)  | `CRM_BFF_URL`           |
| `/api/auth/*`      | `http://localhost:3001` (auth-bff) | `AUTH_BFF_URL`          |

Pasos:

1. Levantar la infraestructura y el IdP del platform (`docker compose --profile infra --profile idp up -d` desde `konnectere-platform`).
2. Levantar `konnectere-auth-bff` en `:3001` (copiar `.env.template`).
3. Levantar `konnectere-crm-bff` en `:3003`:

   ```bash
   pnpm db:migrate && pnpm build && pnpm db:seed && pnpm dev
   ```

4. En este repo:

   ```bash
   pnpm dev    # http://localhost:5173
   ```

5. Entrar a `http://localhost:5173/auth/login` y autenticarse. El realm de dev define los permisos `crm:*`:
   - `demo.admin` (rol `platform-admin`): todo.
   - `demo.viewer` (rol `crm-viewer`): sólo lectura.
   - Un usuario con rol `crm-manager` también sirve.

Si el BFF corre en otros puertos:

```bash
CRM_BFF_URL=http://localhost:4003 AUTH_BFF_URL=http://localhost:4001 pnpm dev
```

### 2.2 Sin BFF: tests con MSW

El BFF simulado con MSW 3 (`src/test/bff.ts`) sólo se usa en **tests** (Vitest). Sirve para revisar pantallas y flujos sin levantar servicios, pero no se puede abrir como servidor de desarrollo:

```bash
pnpm test:watch    # Vitest en modo observación, con los handlers MSW
pnpm test          # una pasada con cobertura (umbral 80 % de líneas)
```

### 2.3 Lo que este repo no tiene

- No hay suite Playwright (`e2e/`) en este repo. Las pruebas de extremo a extremo del ecosistema viven en otros repos.
- No hay `window.__KNX_ENV__` ni `public/config/env.js` (eso es del shell).

## 3. Calidad antes de un PR

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm build:remote
pnpm check:size
pnpm verify:forbidden    # términos prohibidos
# o todo junto:
pnpm verify
```

`pnpm check:size` compara contra `bundle-budget.json` (librería y remote). Los hooks de husky ejecutan lint-staged y commitlint.

## 4. Integrar el MFE en el shell

Hay dos formas, que pueden convivir. El shell (`konnectere-shell`) decide cuál usar.

### 4.1 Build-time (npm)

El shell instala el paquete con el alias `@konnectere/crm-web` (`npm:@konnectere/konnectere-crm-web@<versión exacta>`) y lo registra en `src/modules/registry.ts`, entre los marcadores:

```ts
// mfe:imports:start
import { crmModule } from '@konnectere/crm-web';
// mfe:imports:end

export const registeredModules = [
  authModule,
  // mfe:modules:start
  crmModule,
  // mfe:modules:end
];
```

Los marcadores `mfe:*` son obligatorios: el CLI los edita. Nunca los borres a mano.

Además, el shell necesita el `@source` de Tailwind para las clases del CRM (`src/app.css`, entre `/* mfe:sources:start */` y `/* mfe:sources:end */`). El CLI lo agrega solo.

Con esto el CRM aparece en la navegación del shell (`crmModule.navigation`) y sus rutas bajo `/crm`. La navegación, las rutas, los permisos y el contexto salen del manifest; no hay que escribirlos en el shell.

### 4.2 Module Federation en runtime (opcional)

El remote se publica aparte y el shell lo carga al arrancar, sin instalar nada. Build del remote:

```bash
pnpm build:remote    # genera dist-remote/remoteEntry.js
```

`vite.remote.config.ts` lo configura así:

- Nombre de federación `konnectere_crm`, archivo `remoteEntry.js`, expone `./module` (default export = `KonnectereModule`).
- Compartidos singleton: `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@konnectere/ui`, `@konnectere/contracts`, `@konnectere/auth-web`. Así no se duplican React, el router ni la caché.

**Registro de remotes en el shell.** El shell lee `REMOTES_URL` (por defecto `/config/remotes.json`), un arreglo con entradas `{ id, url, enabled }`. Ejemplo:

```json
[{ "id": "crm", "url": "https://<host-del-remote>/remoteEntry.js", "enabled": true }]
```

`id` debe ser `crm`: el shell registra el remote con ese nombre y lo carga con `crm/module`. El nombre `konnectere_crm` es el del contenedor de Vite y no se usa en el registro.

**Activación.** El shell sólo carga remotes con `MF_ENABLED=true` (`VITE_MF_ENABLED` en dev). Con `false` se ignora `REMOTES_URL` por completo.

**Resolución y fallback.** Ver el diagrama. Puntos clave:

- Los candidatos son primero los manifests build-time y después los remotos. Si el mismo `id` (o el mismo `basePath`) aparece en ambos, **gana el build-time** y el remoto se descarta con un aviso de "id duplicado".
- Si `remotes.json` no responde, el shell sigue sin remotes y lo reporta.
- Si un remote no responde en 10 s, no exporta `./module` o falla la carga, sólo ese módulo se omite. Los demás siguen.

```mermaid
flowchart TD
  S[bootstrap del shell] --> R["registeredModules (build-time): crmModule"]
  S --> M{MF_ENABLED?}
  M -- no --> V
  M -- sí --> F["GET REMOTES_URL (remotes.json)"]
  F -- falla --> FF["ModuleFailure 'remotes': el shell sigue sin remotes"]
  F -- ok --> E["entradas con enabled = true"]
  E --> L["loadRemote('crm/module') con timeout de 10 s"]
  L -- falla o sin ./module --> LF["ModuleFailure del remote: se omite"]
  L -- ok --> C[candidato remoto]
  R --> V
  C --> V["validateModules: esquema + id y basePath únicos"]
  V -- id o basePath duplicado --> D["Descarta el remoto: gana el build-time"]
  V -- válido --> I["init(ctx) de cada módulo, aislando fallos"]
```

**Remote con el mismo id que el build-time.** Si querés probar el remote, quitá antes el paquete del build-time (`pnpm mfe:remove crm`) o usá un entorno sin build-time. Si no, el remoto siempre pierde.

### 4.3 CLI del shell

Desde `konnectere-shell` (ADR 0011):

| Comando                                               | Qué hace                                                                                                                    |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `pnpm mfe:add crm`                                    | Instala `@konnectere/crm-web` (versión exacta del canal), agrega import y registro entre marcadores, y el `@source`.        |
| `pnpm mfe:add crm --channel next`                     | Igual, forzando el canal (`beta`, `next` o `latest`).                                                                       |
| `pnpm mfe:add crm --mode remote --url <url> --env qa` | Agrega/actualiza la entrada en `k8s/overlays/qa/remotes.json` (envs: `develop`, `qa`, `production`). No instala nada.       |
| `pnpm mfe:remove crm`                                 | Quita el registro, el `@source` y la dependencia.                                                                           |
| `pnpm mfe:remove crm --mode remote --env qa`          | Quita la entrada de `remotes.json` de ese ambiente.                                                                         |
| `pnpm mfe:list`                                       | Lista los MFE registrados, canal instalado y si hay una versión más nueva en su canal. `--offline` no consulta el registro. |
| `pnpm mfe:sync-channel next`                          | Para cada MFE registrado, instala la última versión de ese dist-tag (si no existe, cae a `latest` y avisa).                 |

Notas del CLI:

- El token del registro sale de `npm_config_//npm.pkg.github.com/:_authToken` o `NODE_AUTH_TOKEN`; si faltan, lo pide a `gh auth token`. Viaja sólo en el entorno del proceso hijo.
- Si el paquete no tiene el dist-tag del canal (por ejemplo, `next` todavía no se publicó), el CLI usa `latest` y avisa. Cuando el canal exista, corré `mfe:sync-channel`.

### 4.4 Canales

El canal sale de la rama del repo del MFE, y el de la versión publicada, del dist-tag:

| Rama      | Canal  | Dist-tag | Versión publicada |
| --------- | ------ | -------- | ----------------- |
| `develop` | beta   | `beta`   | `X.Y.Z-beta.N`    |
| `qa`      | next   | `next`   | `X.Y.Z-next.N`    |
| `master`  | latest | `latest` | `X.Y.Z`           |

El shell hace lo mismo con su propia rama (`develop` = beta, etc.). Las ramas `feature/*` usan `beta` salvo que el CLI reciba `--channel`.

## 5. Cambiar el CRM en local y verlo en el shell

1. Cambiar el CRM en su repo y abrir PR a `develop`.
2. Al mergear, el release publica `X.Y.Z-beta.N` (dist-tag `beta`).
3. En el shell, `pnpm mfe:sync-channel beta` y levantar `pnpm dev`.
4. Para revisar un cambio sin publicar, usá el modo standalone (sección 2.1). Integrar un build local en el shell no está automatizado.

La propagación automática (keywords del paquete, notificación al shell) está documentada en la guía del platform.

## 6. Ver también

- Pantallas, permisos y endpoints: [pantallas.md](./pantallas.md).
- Variables y configuración: [configuracion.md](./configuracion.md).
- Guía maestra del ecosistema (crear un MFE nuevo, gitflow, CI/CD, despliegue): [guia-implementacion.md del platform](https://github.com/konnectere/konnectere-platform/blob/develop/docs/guia/guia-implementacion.md).
- Contrato `KonnectereModule`, build-time y Module Federation opcional: [ADR 0002 del platform](https://github.com/konnectere/konnectere-platform/blob/develop/docs/adr/0002-contrato-konnectere-module.md).
- Propagación de MFE al shell: [ADR 0011 del platform](https://github.com/konnectere/konnectere-platform/blob/develop/docs/adr/0011-propagacion-mfe-al-shell.md).
