# Arquitectura de konnectere-crm-web

## Capas

```
module.tsx (manifest) -> pages/* -> components/* (EntityForm, KanbanBoard, EntityTable...) -> api/hooks.ts (TanStack Query) -> api/client.ts -> ctx.http
```

- **Manifest** (`src/module.tsx`): `defineModule` con rutas relativas, navegación con `permission` por ítem y `init(ctx)` que guarda
  el `http` del host y el locale. Cada ruta va envuelta en `RequireAuth` + `RequirePermission` (de `@konnectere/auth-web`).
- **Cliente** (`src/api/client.ts`): tipado del contrato REST del crm-bff. `update(id, version, patch)` envía `version` en el cuerpo;
  `remove(id, version?)` usa `If-Match`. El import CSV usa `fetch` directo (cuerpo `text/csv`, mismas cookies); el token
  CSRF sale de `readCsrfToken()` de `@konnectere/contracts` (`__Host-<prefijo>_csrf` y, si no está, `<prefijo>_csrf`).
- **Listados de servidor** (`useEntityList`): orden, búsqueda con debounce, filtros y cursor. Un `DataTable` con `manualPagination`
  necesita `rowCount`: como no hay totales, se calcula para que "siguiente" exista sólo si hay `nextCursor`.
- **Formularios** (`EntityForm`): React Hook Form + zod 4 en una `Sheet`; se monta sólo abierto (estado limpio por apertura);
  mapea 400/422 a un `Alert` y **409** al `ConflictDialog` (recarga el registro y rehace el formulario).
- **Kanban** (`KanbanBoard`): `@dnd-kit/core` con `PointerSensor` y `KeyboardSensor` con un `coordinateGetter` por **orden de columnas**
  (no por píxeles) y `closestCenter`; anuncios de accesibilidad localizados; el selector "Mover a" es la alternativa al arrastre.
  `useMoveDeal` aplica actualización optimista y revierte (y avisa del 409) si falla.

## Decisiones

1. **Sin librería de gráficos**: el embudo es CSS sobre tokens (`bg-primary`, `bg-muted`); una dependencia de charts no aportaba y
   complica el theming por marca.
2. **`@dnd-kit/core` 6 / `sortable` 10** (estables) en lugar de `@dnd-kit/react` (0.x, pre-1.0).
3. **Permisos en dos niveles**: la ruta exige el permiso de lectura y cada acción de escritura se oculta con `usePermission`; el BFF
   revalida siempre.
4. **MSW como contrato ejecutable**: `src/test/bff.ts` replica el contrato real del BFF (incluidos 409/428/422); cualquier cambio del
   contrato debe reflejarse ahí y en `src/api/types.ts`.
5. **Locale**: `Intl` con el idioma activo de `useI18n` (`useFormat`); fuera de React, `currentLocaleTag`; las fechas del BFF viajan en ISO 8601 y los montos como string decimal
   (sin pérdida de precisión).
