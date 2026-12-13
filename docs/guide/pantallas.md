# Pantallas y rutas

Inventario de cada ruta del MFE de CRM (`crmModule`, `id: crm`, `basePath: /crm`). Fuente: `src/module.tsx`, `src/pages/*.tsx`, `src/components/*.tsx` y `src/api/client.ts`.

Las rutas del manifest son relativas a `/crm`; la columna "Ruta" muestra la absoluta.

## Guardas de acceso

Toda ruta privada se monta con la misma envoltura (`guarded()` en `src/module.tsx`):

```text
RequireAuth  ->  RequirePermission(permiso)  ->  página
```

```mermaid
flowchart TD
  R[Navegación a /crm/...] --> A{RequireAuth: hay sesión?}
  A -- no --> L["Redirige a /auth/login?returnTo=..."]
  A -- cargando --> S[Spinner]
  A -- sí --> P{RequirePermission: hasPermission}
  P -- no --> F["ErrorState de acceso denegado (auth-web)"]
  P -- sí --> PG[Página]
  PG --> B{Acción de escritura}
  B -- usePermission(write) falso --> H[Botón o acción oculta]
  B -- usePermission(write) verdadero --> W[Mutación contra el BFF]
  W -- 409 --> C[ConflictDialog: Recargar]
  W -- 403 o 4xx --> E[Mensaje de error del problem+json]
```

Notas:

- `RequireAuth` redirige; `RequirePermission` no redirige, muestra un 403 en la misma página. La pantalla de 403 es la de `@konnectere/auth-web` (`guard.forbiddenTitle`). El CRM tiene sus propias claves `forbiddenTitle`/`forbiddenDescription` en `src/i18n/messages*.ts`, pero **no se usan** en ningún componente (ver bugs).
- Mientras la sesión carga, `RequirePermission` no renderiza nada.
- Ocultar un botón no es seguridad: el BFF vuelve a validar cada permiso.
- En el `dev/main.tsx` del repo, el layout muestra sólo los enlaces de navegación cuyo permiso tiene el usuario (`hasPermission(item.permission)`).

## Mapa de permisos por pantalla

| Permiso               | Lectura de                                      | Escritura habilita                                         |
| --------------------- | ----------------------------------------------- | ---------------------------------------------------------- |
| `crm:companies.read`  | Empresas (listado y detalle)                    | `crm:companies.write`: alta, edición y borrado de empresas |
| `crm:contacts.read`   | Contactos (listado, detalle, export CSV)        | `crm:contacts.write`: alta, edición y borrado de contactos |
| `crm:deals.read`      | Panel, Oportunidades, tabs de deals             | `crm:deals.write`: alta, edición, borrado y mover de etapa |
| `crm:activities.read` | Actividades, tabs de actividades y timeline     | `crm:activities.write`: alta y completar/reabrir           |
| `crm:pipelines.write` | Configuración de pipelines (sólo con escritura) | Todo lo de la pantalla de pipelines                        |
| `crm:import.write`    | (no aplica)                                     | Botón "Importar" de contactos                              |

Los permisos del módulo están en `src/lib/permissions.ts` (`PERM`) y `ALL_PERMISSIONS` es el arreglo que el manifest declara.

## Pantallas

### Panel: `/crm`

- **Permiso:** `crm:deals.read`.
- **Muestra:** título "Panel de CRM"; la descripción es el nombre del pipeline por defecto (o "Resumen de ventas" si no hay datos). Cuatro KPI: oportunidades abiertas, monto ponderado (por moneda), ganadas del mes (cantidad y montos), actividades vencidas. Las vencidas enlazan a `/crm/activities` y se muestran en rojo si hay más de cero. Debajo, el **embudo** por etapa (`FunnelChart`, CSS puro, sin librería de charts).
- **Acciones:** sólo navegación (enlace a vencidas).
- **Endpoints:** `GET /api/crm/v1/dashboard` (la UI no envía `pipelineId`).
- **Estados:**
  - Carga: `Skeleton`.
  - Error: `ErrorState` con "No pudimos cargar los datos." y botón Reintentar.
  - Vacío: sin etapas en el pipeline muestra `EmptyState` "No hay pipeline configurado" (con la sugerencia de crear uno en Configuración).
  - Sin permiso: 403 de auth-web.

### Empresas: `/crm/companies`

- **Permiso:** `crm:companies.read`. Alta, edición y borrado requieren `crm:companies.write`.
- **Muestra:** `DataTable` en modo servidor con columnas nombre (enlace al detalle), industria, tamaño (badge), ciudad, etiquetas, fecha de alta y acciones.
  - Búsqueda por texto (`q`), con debounce de 300 ms.
  - Filtro por tamaño (`MICRO`, `SMALL`, `MEDIUM`, `LARGE`, `ENTERPRISE`, o "Todos").
  - Orden por `name`, `createdAt` y `updatedAt`. Industria y ciudad no ordenan.
  - Paginación por cursor de 25 filas. "Siguiente" se habilita sólo si el BFF devuelve `nextCursor`.
- **Acciones:**
  - "Nueva empresa" (write): abre `CompanyFormSheet`.
  - Editar por fila (write): mismo formulario con la versión leída.
  - Eliminar por fila (write): `ConfirmDialog` y después `DELETE` con `If-Match` (versión del registro). Si falla, el diálogo queda abierto con el `detail` del problem+json; un 404 cuenta como borrado.
- **Formulario de empresa:** `name` obligatorio (máx. 200); `website` debe empezar con `http://` o `https://`; `country` de 2 caracteres; `size` opcional; etiquetas.
- **Endpoints:**
  - `GET /companies` (`q`, `size`, `sort`, `limit=25`, `cursor`).
  - `POST /companies` (alta).
  - `PATCH /companies/:id` (edición, con `version` en el cuerpo).
  - `DELETE /companies/:id`.
  - `GET /tags` (opciones de etiquetas).
- **Estados:**
  - Carga: `DataTable` con `loading`.
  - Vacío: "Todavía no hay empresas" y "Creá la primera o importá contactos con su empresa."
  - Error: mensaje "No pudimos cargar los datos." con Reintentar.
  - Sin permiso de escritura: no aparecen "Nueva empresa" ni Editar/Eliminar; la lectura sigue disponible.
  - Conflicto (409 al editar): `ConflictDialog`.

### Detalle de empresa: `/crm/companies/:id`

- **Permiso:** `crm:companies.read`. Editar requiere `crm:companies.write`. Las tabs requieren sus lecturas propias (ver abajo).
- **Muestra:** breadcrumb (Empresas / nombre) y cuatro tabs:
  - **Datos:** identificador fiscal (`taxId`), industria, tamaño, sitio web, dirección completa y etiquetas.
  - **Oportunidades** (`crm:deals.read`): oportunidades de la empresa en tabla resumida (título, etapa, monto, fecha de cierre). Botón "Nueva oportunidad" con `crm:deals.write`.
  - **Actividades** (`crm:activities.read`): actividades de la empresa sin las automáticas. Botón "Nueva actividad" con `crm:activities.write`. Casilla para completar/reabrir (sólo con escritura).
  - **Línea de tiempo** (siempre visible): incluye las actividades automáticas; es de sólo lectura.
- **Acciones:** Editar (write) con `PATCH` y versión; crear oportunidad y actividad vinculadas a la empresa.
- **Endpoints:**
  - `GET /companies/:id`.
  - `GET /companies/:id/timeline?limit=25&cursor=...`.
  - `GET /deals?companyId=:id&limit=50`.
  - `GET /activities?companyId=:id&limit=50&system=false`.
  - `POST /deals`, `POST /activities`, `PATCH /activities/:id`, `PATCH /companies/:id`.
  - Opciones de formularios: `GET /companies`, `GET /contacts`, `GET /pipelines`, `GET /tags`.
- **Estados:**
  - Carga: encabezado "…" y `Skeleton`.
  - Error: `ErrorState` que reemplaza toda la página, con Reintentar.
  - Vacío: Oportunidades "Todavía no hay oportunidades"; Actividades "No hay actividades"; Línea de tiempo "Sin movimientos todavía".
  - Sin permiso: no aparecen la tab de oportunidades ni la de actividades si faltan sus permisos de lectura.
- **Observación:** mientras cargan las tabs de oportunidades y actividades, se muestran los estados vacíos y no un `Skeleton` (ver bugs).

### Contactos: `/crm/contacts`

- **Permiso:** `crm:contacts.read`. Alta, edición y borrado requieren `crm:contacts.write`. Importar requiere `crm:import.write`.
- **Muestra:** `DataTable` en modo servidor con nombre (enlace), email, teléfono, empresa (enlace) y etiquetas. Búsqueda con debounce de 300 ms, orden por `name`, `createdAt` y `updatedAt`, paginación por cursor de 25.
- **Acciones:**
  - "Exportar": enlace de descarga `contacts.csv` a `GET /contacts/export?q=...` (navegación directa; la cookie de sesión viaja sola). La UI no pide un permiso específico para exportar; lo decide el BFF.
  - "Importar" (`crm:import.write`): `ImportDialog`. Sube un CSV (`text/csv`) y muestra el reporte: totales, creados, actualizados, sin cambios, fallidos y tabla de errores por fila (fila, campo, mensaje). Si el BFF trunca los errores, lo indica.
  - "Nuevo contacto" y Editar/Eliminar por fila (write).
- **Formulario de contacto:** `name` obligatorio; `email` válido o vacío; empresa como combobox (hasta 100 opciones); etiquetas.
- **Endpoints:**
  - `GET /contacts`, `POST /contacts`, `PATCH /contacts/:id`, `DELETE /contacts/:id`.
  - `POST /contacts/import` (cuerpo `text/csv`, con `X-CSRF-Token`).
  - `GET /contacts/export`.
  - `GET /companies?limit=100&sort=name` (opciones), `GET /tags`.
- **Estados:** carga (`DataTable`), vacío ("Todavía no hay contactos", "Creá uno o importá un archivo CSV."), error (`loadError`), sin permiso de escritura (sin alta ni acciones de fila), import oculto sin `crm:import.write`.

### Detalle de contacto: `/crm/contacts/:id`

- **Permiso:** `crm:contacts.read`. Editar requiere `crm:contacts.write`.
- **Muestra:** datos (email, teléfono, cargo, empresa con enlace y etiquetas) y las mismas cuatro tabs que el detalle de empresa, filtradas por `contactId`.
- **Endpoints:** `GET /contacts/:id`, `GET /contacts/:id/timeline?limit=25`, `GET /deals?contactId=:id&limit=50`, `GET /activities?contactId=:id&limit=50&system=false`, `PATCH /contacts/:id`, más los de alta de oportunidad y actividad.
- **Estados:** iguales al detalle de empresa.

### Oportunidades: `/crm/deals`

- **Permiso:** `crm:deals.read`. Mover, crear, editar y borrar requieren `crm:deals.write`.
- **Muestra:** buscador y dos vistas:
  - **Kanban** (por defecto): una columna por etapa del pipeline por defecto, con contador, y una tarjeta por oportunidad (título, monto, probabilidad, empresa y fecha de cierre).
  - **Tabla:** `DataTable` en modo servidor (título, empresa, etapa, monto, probabilidad, fecha de cierre, acciones). Orden por `title`, `amount`, `createdAt` y `updatedAt`.
- **Acciones:**
  - Mover de etapa, por tres caminos equivalentes:
    - **Puntero:** arrastrar la tarjeta (activación a partir de 6 px).
    - **Teclado:** Espacio o Enter levanta la tarjeta, flechas izquierda/derecha cambian de columna, Espacio o Enter la suelta, Esc cancela. Los anuncios para lectores de pantalla están en es y en.
    - **Alternativa sin arrastre:** selector "Mover a" dentro de la tarjeta.
  - El movimiento es **optimista**: cambia la columna al instante y vuelve atrás si el BFF falla.
  - "Nueva oportunidad", Editar y Eliminar (write). En el formulario, la etapa inicial se elige sólo al crear.
- **Endpoints:**
  - `GET /deals/board?q=...` (kanban).
  - `PATCH /deals/:id/stage` con `{ stageId, version }`.
  - `GET /deals` (tabla), `POST /deals`, `PATCH /deals/:id`, `DELETE /deals/:id`.
  - Opciones: `GET /pipelines`, `GET /companies?limit=100&sort=name`, `GET /contacts?limit=100&sort=name`, `GET /tags`.
- **Estados:**
  - Carga del kanban: `Skeleton`.
  - Error del kanban: sólo un 404 (el BFF no tiene pipelines) muestra `EmptyState` "No hay pipeline configurado"; cualquier otro error (403, 5xx, red) muestra `ErrorState` con "Reintentar".
  - Columna vacía: "Sin oportunidades".
  - Tabla vacía: "Todavía no hay oportunidades".
  - Conflicto al mover (409): el tablero vuelve al estado del servidor y aparece `ConflictDialog`.
  - Sin permiso de escritura: tablero de sólo lectura (no se arrastra, no hay selector ni botones de edición).

### Actividades: `/crm/activities`

- **Permiso:** `crm:activities.read`. Alta y completar/reabrir requieren `crm:activities.write`.
- **Muestra:** cinco vistas (tabs) con paginación "Cargar más" (25 por página):

| Vista       | Filtros enviados                                                   |
| ----------- | ------------------------------------------------------------------ |
| Pendientes  | `completed=false`, `system=false`                                  |
| Vencidas    | `overdue=true`, `sort=dueAt`                                       |
| Hoy         | `completed=false`, `dueFrom` y `dueTo` del día local, `sort=dueAt` |
| Próximas    | `completed=false`, `dueFrom` = fin del día local, `sort=dueAt`     |
| Completadas | `completed=true`, `system=false`                                   |

- Cada actividad muestra asunto, tipo (llamada, reunión, tarea, nota), vencimiento (en rojo si está vencida), oportunidad, contacto y empresa, y las notas.
- **Acciones:**
  - "Nueva actividad" (write): alta con tipo, asunto, vencimiento, notas, empresa y contacto.
  - Casilla para completar o reabrir (write). Envía `PATCH /activities/:id` con `completed` y `version`.
- **Endpoints:** `GET /activities` (filtros de arriba, `limit=25`, `cursor`), `POST /activities`, `PATCH /activities/:id`, y opciones `GET /companies` y `GET /contacts`.
- **Estados:**
  - Carga: `Skeleton`.
  - Error: `ErrorState` con Reintentar.
  - Vacío: "No hay actividades" y "Nada para mostrar con este filtro."
  - Conflicto al completar (409): `ConflictDialog`; "Recargar" invalida las actividades. Cualquier otro error se muestra en un aviso (`role=alert`) junto a la lista.
  - Sin escritura: casillas deshabilitadas y sin botón de alta.

### Configuración de pipelines: `/crm/settings/pipelines`

- **Permiso:** `crm:pipelines.write`. Es la única pantalla que exige escritura para entrar, y el enlace de navegación sólo aparece con ese permiso.
- **Muestra:** pestañas (`role="tablist"`) con los pipelines, y para el seleccionado sus etapas en orden (nombre, probabilidad por defecto, tipo `OPEN`/`WON`/`LOST`).
- **Acciones:**
  - "Nuevo pipeline": crea uno con nombre "Pipeline N".
  - "Usar como pipeline por defecto" (si no lo es).
  - Reordenar etapas por arrastre, con teclado o con los botones "Subir" y "Bajar".
  - "Agregar etapa", editar etapa y eliminar etapa (con confirmación).
- **Endpoints:**
  - `GET /pipelines`.
  - `POST /pipelines`.
  - `PATCH /pipelines/:id` (por ejemplo `{ isDefault: true, version }`).
  - `PUT /pipelines/:id/stages/order` con `{ stageIds }`.
  - `POST /pipelines/:id/stages`.
  - `PATCH /pipelines/:id/stages/:stageId`.
  - `DELETE /pipelines/:id/stages/:stageId`.
  - El cliente tiene `pipelines.remove` (`DELETE /pipelines/:id`), pero **ninguna pantalla lo usa**.
- **Estados:** carga `Skeleton`; error `ErrorState`; sin pipelines, `EmptyState` "No hay pipelines"; errores de acciones en un `Alert` con el `detail` del problem+json.

## Pantallas fuera de este repo

- `/auth/login` y las demás rutas `/auth/*`: las provee `@konnectere/auth-web` (`authModule`). En el dev standalone se montan junto al CRM.
- Shell y navegación global: los define el host (`konnectere-shell`), que toma `crmModule.navigation`.
