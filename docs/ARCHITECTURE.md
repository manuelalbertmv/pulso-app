# PULSO — Arquitectura Técnica y Diseño del Sistema

## 1. Visión General

**PULSO** es un asistente personal de productividad offline-first para iOS (Expo / React Native + TypeScript) con lenguaje visual **Obsidian Glass + Liquid Glass + Neon Violet**, recordatorios locales persistentes adaptados al límite real de iOS (64 notificaciones locales programadas), y sincronización bidireccional tolerante a fallos con **Notion** (páginas no estructuradas y bloques).

```
┌──────────────────────────────────────────────────────────────────────┐
│                         PRESENTATION LAYER                           │
│  app/ (Expo Router) ──► src/screens/ ──► src/components/ (Glass UI)  │
│  src/theme/ (3-Layer Tokens)   │   src/animations/ (Reanimated 4)    │
└───────────────────┬────────────┴──────────────────┬──────────────────┘
                    │                               │
                    ▼                               ▼
┌───────────────────────────────┐   ┌──────────────────────────────────┐
│     STATE & ORCHESTRATION     │   │      NOTIFICATIONS ENGINE        │
│  src/state/ (Zustand Store)   │   │  src/notifications/              │
│  src/hooks/ (TanStack Query)  │◄──┤  - Rolling 64-slot iOS Scheduler │
│  src/services/ (Use Cases)    │   │  - Persistent Repetitive Engine  │
└──────────────┬────────────────┘   │  - Daily Summary Builder         │
               │                    │  - Quick Actions (Complete/Snooze)│
               ▼                    └──────────────────────────────────┘
┌───────────────────────────────┐   ┌──────────────────────────────────┐
│     LOCAL SOURCE OF TRUTH     │   │    SYNC & NOTION INTEGRATION     │
│  src/database/ (SQLite)       │◄─►│  src/sync/ (Independent Engine)  │
│  src/repositories/            │   │  - Outbox Queue + Exponential    │
│  - activities, categories     │   │    Backoff + Deduplication       │
│  - clients, sync_queue        │   │  - Conflict Detection & Resolver │
│  - sync_conflicts, settings   │   │  src/integrations/notion/        │
│  - notion_page_mappings       │   │  - Unstructured Page Block Parser│
└───────────────────────────────┘   │  - SecureStore Token Storage     │
                                    └──────────────────┬───────────────┘
                                                       │ OAuth Only
                                                       ▼
                                    ┌──────────────────────────────────┐
                                    │   DEBIAN 13 OAUTH PROXY SERVER   │
                                    │   server/notion-oauth-proxy/     │
                                    │   (Opcional para uso diario;     │
                                    │    app funciona 100% offline)    │
                                    └──────────────────────────────────┘
```

## 2. Separación de Capas (Estructura del Proyecto)

| Carpeta | Responsabilidad |
|---|---|
| `app/` | Rutas de Expo Router (`_layout.tsx`, tabs nativos/glass, modales `formSheet`) |
| `src/presentation/` | ViewModels, adaptadores de formato y utilidades puras de presentación |
| `src/components/` | Sistema de componentes Obsidian Liquid Glass (`ObsidianGlassCard`, `LuminousBorder`, `AmbientAura`, `GlassButton`, `GlassChip`, etc.) |
| `src/screens/` | Pantallas principales (`Dashboard`, `Actividades`, `Calendario`, `Clientes`, `Configuración`, `ActivityEditor`, `NotionImport`, `ConflictResolver`, `DailySummary`, `CategoryManager`) |
| `src/navigation/` | Constantes de navegación, rutas tipadas y configuración de barra de tabs glass |
| `src/database/` | Adaptador SQLite desacoplado (`DatabaseAdapter`), migraciones versionadas y seed inicial |
| `src/models/` | Entidades de dominio, tipos estrictos TypeScript, enums de prioridad/estado/sincronización |
| `src/repositories/` | Acceso a datos SQLite puro sin lógica de UI (`ActivityRepository`, `CategoryRepository`, `ClientRepository`, `SyncQueueRepository`, `ConflictRepository`, `NotionMappingRepository`, `SettingsRepository`) |
| `src/services/` | Casos de uso de negocio que coordinan repositorios, notificaciones y cola de sincronización |
| `src/notifications/` | Motor de recordatorios persistentes, planificador deslizante respetando límite de 64 notificaciones en iOS, generador de resumen diario y acciones rápidas |
| `src/integrations/notion/` | Cliente REST de Notion, parser de bloques (`to_do`, `bulleted_list_item`, `numbered_list_item`, `paragraph`), vista previa de importación y cliente OAuth |
| `src/sync/` | Sync Engine independiente: cola offline persistente, sincronización incremental, reintentos, deduplicación por `notionBlockId` y resolución de conflictos |
| `src/hooks/` | Hooks React y TanStack Query para sincronización remota no bloqueante |
| `src/state/` | Store Zustand para estado reactivo de la aplicación, preferencias visuales y filtros |
| `src/theme/` | Sistema de diseño en 3 capas (`primitive` → `semantic` → `component`) |
| `src/animations/` | Primitivas Reanimated 4 (UI thread worklets, curves Apple/Emil Kowalski, soporte nativo a Reduce Motion y haptics) |
| `src/utils/` | Fechas, UUIDs, validación, cálculo de resúmenes diarios/semanales, exportación/respaldo JSON |
| `src/tests/` | Suite automatizada de pruebas unitarias e integración (DB, CRUD, recordatorios, sync, conflictos, Notion) |
| `server/notion-oauth-proxy/` | Servicio intermediario Node.js/TypeScript para intercambio OAuth de Notion desplegable en Debian 13 |

## 3. Decisiones Clave de Arquitectura

### 3.1. Offline-First Real con Adaptador SQLite Testable
- **SQLite** es la única fuente de verdad local (`expo-sqlite` en iOS/Android).
- Toda operación (crear, editar, completar, posponer, eliminar) escribe primero en SQLite, actualiza notificaciones locales y encola una mutación en `sync_queue` de forma atómica.
- La capa `DatabaseAdapter` abstrae la ejecución SQL, permitiendo ejecutar pruebas de integración reales en Node.js usando el módulo nativo `node:sqlite` (Node 24+) sin mocks frágiles.

### 3.2. Motor de Recordatorios Persistentes bajo el Límite Real de iOS
- iOS permite un máximo de **64 notificaciones locales programadas simultáneamente** por aplicación.
- PULSO implementa un **Rolling Budget Scheduler (`MAX_IOS_SCHEDULED = 60`, reservando 4 slots de margen)**:
  1. Reserva 1 slot prioritario para el **Resumen Diario** configurado.
  2. Calcula las ocurrencias futuras de cada actividad activa según su `ReminderConfig` (`startTime`, `endTime`, `intervalMinutes`, `repeatDays`).
  3. Ordena todas las ocurrencias cronológicamente (priorizando urgentes/altas en empates) y programa las próximas 59 ocurrencias en `expo-notifications`.
  4. Al completar/cancelar una actividad, cancela inmediatamente todos los IDs de notificación asociados a esa actividad y rellena el presupuesto con ocurrencias futuras.
  5. Al iniciar o volver a primer plano (y tras reiniciar el iPhone), ejecuta `reconcileSchedule()` para reconstruir la ventana deslizante sin procesos permanentes en segundo plano.

### 3.3. Sincronización Bidireccional Segura con Notion (Páginas y Bloques)
- Compatible con páginas libres sin requerir bases de datos estructuradas.
- Mantiene la tabla `notion_page_mappings` (página Notion ↔ categoría PULSO) y las columnas `notionBlockId`, `notionPageId`, `notionBlockType`, `notionLastEditedTime` y `localContentHash` en cada actividad.
- **Detección de conflictos**: compara `localUpdatedAt` vs `lastSyncedAt` y `remoteLastEditedTime` vs `notionLastEditedTime`. Si ambos cambiaron desde la última sincronización, conserva ambas versiones en `sync_conflicts` y pausa la sobrescritura hasta que el usuario elija (`keep_local`, `keep_remote`, `merge`).
- **Seguridad OAuth**: ningún `NOTION_CLIENT_SECRET` vive en el bundle móvil. El intercambio de código OAuth se delega al proxy ligero en `server/notion-oauth-proxy/` y los tokens resultantes se guardan cifrados en iOS Keychain vía `expo-secure-store`.

### 3.4. Lenguaje Visual Obsidian Glass + Liquid Glass + Neon Violet
- Tokens en 3 capas (`src/theme/tokens.ts`): primitivos exactos de la paleta PULSO → semánticos → tokens de componente.
- Superficies construidas con `expo-blur` (`BlurView` estático sin animar `intensity`), capas de gradiente especular (`expo-linear-gradient`), bordes finos iluminados con resplandor violeta sutil y aura ambiental de muy baja frecuencia.
- **Respeta accesibilidad iOS**: `useReducedMotion()` y preferencia de intensidad de animaciones (`full` | `subtle` | `reduced`) + contraste WCAG AA ≥ 4.5:1 (`#F5F3FA` y `#B4AFC2` / `#A5A0B0` verificados sobre Obsidian Glass).
