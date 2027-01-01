# PROJECT_STATUS — PULSO (Personal Productivity Assistant)

Última actualización: 2027-01-01

---

## 1. Estado Real del Proyecto

- **Código fuente y arquitectura modular:** Implementados en TypeScript estricto sobre Expo SDK 58 + Expo Router + React Native 0.88.2.
- **Verificación ejecutada en este entorno (Windows 11, Node v24.11.0):**
  - Verificación de tipos TypeScript (`npm run typecheck`): **APROBADA (0 errores)**.
  - Suite automatizada de pruebas (`npm test` — Vitest + SQLite real `node:sqlite` + servidor OAuth HTTP real): **APROBADA (4/4 suites, 19/19 pruebas)**.
  - Auditoría visual, funcional y de DOM en navegador real (`http://localhost:8081` sobre las 8 pantallas): **APROBADA (0 errores en consola, 0 advertencias DOM/hidratación, animaciones activas confirmadas por muestreo de frames)**.
- **Compilación iOS nativa y ejecución en iPhone físico:** **COMPILADA Y EJECUTADA EN iPHONE 11 (`iOS 27.2.1`)**.
  - Compilado `PULSO-unsigned.ipa` (Release nativo con `main.jsbundle`, `Assets.car`, Hermes y frameworks Expo) vía GitHub Actions en runner `macos-26` (Xcode 26 / Swift 6.2+).
  - Instalado y firmado con Apple ID gratuito en el iPhone 11 físico mediante `iloader v2.4.9` desde la laptop Debian 13 (`Manuel2k4`).
  - Se diagnosticó vía `idevicesyslog` y se corrigió en `src/notifications/driver.ts` el fallo de arranque por `await import('react-native')` (`metroImportAll` disparando `PushNotificationIOS`).
  - Confirmado en dispositivo físico: **PULSO abre correctamente, mantiene la sesión estable, muestra el diálogo nativo de permiso de notificaciones de iOS y dispara notificaciones locales nativas con la app cerrada y pantalla bloqueada (verificado en disparo real a las 14:00 en iPhone 11).**
  - Auditoría completa ejecutada y corregida: alertas exactas por `scheduledTime` + `DATE` trigger, botón de prueba 5 s, swipe corregido en `ReanimatedSwipeable`, apertura en frío desde notificaciones (`getLastNotificationResponseAsync`), callback HTTPS para Notion OAuth, selector horario completo (`07:30`–`22:00` + `±1/±5 min`), edición inline de categorías y hardening del proxy Debian 13. Queda pendiente instalar esta build final auditada en el iPhone 11 y desplegar Notion OAuth en Debian 13.

---

## 2. Funciones Implementadas

### Fase 1 — Fundación, Arquitectura y Sistema Visual Obsidian Glass
- [x] Estructura modular estricta (`app/`, `src/presentation/`, `src/components/`, `src/screens/`, `src/navigation/`, `src/database/`, `src/models/`, `src/repositories/`, `src/services/`, `src/notifications/`, `src/integrations/notion/`, `src/sync/`, `src/hooks/`, `src/state/`, `src/theme/`, `src/animations/`, `src/utils/`, `src/tests/`).
- [x] Sistema de diseño de 3 capas (`primitive → semantic → component`) con paleta exacta **Obsidian Glass + Liquid Glass + Neon Violet** (`#09090D`, `#101016`, `#17151F`, `#201B2B`, `#8B5CF6`, `#A855F7`, `#C4A7FF`, `#F5F3FA`, `#A5A0B0`).
- [x] Componentes premium de cristal: `ObsidianBackdrop`, `ObsidianGlassCard` (BlurView estático + gradiente especular + borde luminoso violeta con pulso respetuoso con Reduce Motion), `GlassButton`, `GlassChip`, `GlassInput`, `ProgressRing`, `SyncStatusPill`, `ActivityCard`, `FloatingGlassTabBar`.
- [x] Soporte de accesibilidad iOS: `useReducedMotion()`, preferencia de intensidad (`Completa` / `Sutil` / `Reducida`), feedback háptico opcional y objetivos táctiles ≥ 44pt.
- [x] Configuración de `app.json` (120fps ProMotion `CADisableMinimumFrameDurationOnPhone`, esquema `pulso://`, `expo-sqlite`, `expo-secure-store`, `expo-notifications`) y perfiles `eas.json`.

### Fase 2 — Base de Datos Offline-First (SQLite) y Repositorios
- [x] Adaptador SQLite desacoplado (`expo-sqlite` en móvil, `node:sqlite` en tests) con WAL y Foreign Keys.
- [x] Migraciones versionadas (`categories`, `clients`, `activities`, `sync_queue`, `sync_conflicts`, `notion_page_mappings`, `scheduled_notifications`, `sync_logs`, `app_settings`).
- [x] Seed automático idempotente de las 7 categorías iniciales: *Empresa*, *Clientes*, *Universidad*, *Hogar*, *Proyectos personales*, *Comandos técnicos*, *Otros*.
- [x] CRUD completo offline de actividades, categorías (incluyendo reordenamiento y reasignación segura al eliminar), clientes y copias de seguridad JSON.

### Fase 3 — Motor de Recordatorios Persistentes iOS y Resúmenes
- [x] Cálculo determinista de ocurrencias repetitivas hasta completar (ej. `08:00`, `12:00`, `16:00`, `20:00`) con ventana horaria, intervalo y días configurables por actividad.
- [x] Planificador deslizante que respeta el límite real de iOS (máximo 60 slots dentro del límite de 64 notificaciones locales, reservando 1 slot para el Resumen Diario y priorizando urgentes).
- [x] Cancelación inmediata de todas las notificaciones asociadas al completar, cancelar o eliminar una actividad.
- [x] Acciones rápidas nativas configuradas (`Completar`, `Posponer 30 min`, `Abrir actividad`, `Abrir resumen`) y reconciliación automática al volver a primer plano.
- [x] Generador de Resumen Diario (con formato de notificación en español) y Resumen Semanal con desglose por día y categoría.

### Fase 4 — Integración Notion, Sync Engine y Proxy OAuth Debian 13
- [x] Parser de páginas libres de Notion (`to_do`, `bulleted_list_item`, `numbered_list_item`, `paragraph`) sin asumir bases de datos estructuradas.
- [x] Sugerencia inteligente de categoría por título de página + Vista previa interactiva antes de importar + deduplicación persistente por `notionBlockId`.
- [x] Sync Engine independiente: cola offline con backoff exponencial, sincronización incremental Push/Pull, detección de conflictos bidireccionales sin sobrescritura silenciosa, resolución manual (`keep_local`, `keep_remote`, `merge`) y preservación intacta de bloques originales en Notion al borrar localmente.
- [x] Almacenamiento seguro de tokens OAuth en iOS Keychain (`expo-secure-store`) sin secretos embebidos.
- [x] Servicio intermediario OAuth listo para Debian 13 (`server/notion-oauth-proxy/`) con systemd unit hardening y plantilla Nginx HTTPS.

### Fase 5 — Pantallas Completas
- [x] Dashboard (`DashboardScreen`)
- [x] Actividades (`ActivitiesScreen`) + Editor completo (`ActivityEditorScreen`)
- [x] Calendario mensual y semanal (`CalendarScreen`)
- [x] Clientes (`ClientsScreen`)
- [x] Configuración (`SettingsScreen`)
- [x] Resumen Diario y Semanal (`DailySummaryScreen`)
- [x] Importación con vista previa desde Notion (`NotionImportScreen`)
- [x] Resolución de conflictos (`ConflictResolverScreen`)
- [x] Gestión de categorías (`CategoryManagerScreen`)

### Fase 6 — Pulido Premium, Pickers Interactivos, Respaldos y Preparación iOS
- [x] Selector visual táctil **Obsidian Glass** de fecha y hora (`GlassDatePicker` con presets `Hoy / Mañana / Próx. lunes / Sin fecha` + calendario mensual desplegable, y `GlassTimePicker` con ajuste fino `±15 min` y presets) integrado en `ActivityEditorScreen` y `SettingsScreen`.
- [x] Restauración completa de copias de seguridad JSON (`expo-document-picker` en iOS/Android + selector nativo en Web) con diálogo de confirmación Obsidian Glass.
- [x] Gestos nativos *Swipe-to-Complete* y *Swipe-to-Snooze* (`ReanimatedSwipeable`) en `ActivityCard` manteniendo botones accesibles.
- [x] Sistema global de toasts y confirmaciones Obsidian Glass (`GlassFeedbackOverlay`) multiplataforma (iOS/Android/Web).
- [x] Icono oficial Obsidian Glass + Neon Violet (`assets/icon.png` 1024×1024, `assets/adaptive-icon.png`, `assets/splash-icon.png`, `assets/favicon.png`) vinculado en `app.json`.
- [x] Script de diagnóstico previo a compilación iOS (`npm run check:ios` → `scripts/check-ios-readiness.mjs`).
- [x] Workflow automático de GitHub Actions (`.github/workflows/build-ios-ipa.yml` sobre `macos-26`) para generar `PULSO-unsigned.ipa` sin Mac y guía para instalación en iPhone 11 con Apple ID gratuito (`docs/IPHONE11_FREE_INSTALL.md`).
- [x] Compilación Release iOS real (`PULSO-unsigned.ipa`), instalación en iPhone 11 físico (`iOS 27.2.1`), corrección de arranque nativo (`src/notifications/driver.ts`) y verificación de inicio + permisos nativos de notificaciones iOS.

---

## 3. Funciones Pendientes / Próximos Pasos

- [ ] Validar en uso diario sobre el iPhone 11: recordatorios persistentes en modo avión, acciones rápidas desde pantalla bloqueada (`Completar` / `Posponer 30 min`), gestos swipe, exportación/restauración de respaldos y fluidez de `BlurView` + animaciones.
- [ ] Desplegar `server/notion-oauth-proxy/` en la laptop/servidor Debian 13 (`Manuel2k4`), configurar `EXPO_PUBLIC_NOTION_CLIENT_ID` y `EXPO_PUBLIC_OAUTH_PROXY_URL` en el build y completar la prueba OAuth + sincronización bidireccional contra tus 5 páginas reales en Notion.
- [ ] (Opcional) Configurar renovación cómoda cada 7 días (reinstalación rápida vía `iloader` o instalación de `SideStore Nightly`) o cuenta Apple Developer si se desea distribución sin renovación semanal.

---

## 4. Errores Conocidos

- Ningún error de compilación TypeScript o prueba fallida pendiente tras verificación.
- Limitación conocida de iOS: tras un reinicio completo del dispositivo, iOS entrega notificaciones ya programadas pero la ventana deslizante de ocurrencias futuras se reabastece cuando el usuario abre o interactúa con la app (comportamiento nativo documentado sin requerir procesos permanentes en segundo plano).

---

## 5. Decisiones Clave de Arquitectura

1. **SQLite como fuente de verdad local con `DatabaseAdapter`**: desacopla `expo-sqlite` para permitir pruebas de integración reales sobre `node:sqlite` sin mocks superficiales.
2. **Rolling Scheduler de 60 slots**: garantiza que PULSO nunca exceda silenciosamente el límite de 64 notificaciones locales pendientes de iOS.
3. **Proxy OAuth externo y opcional**: protege `NOTION_CLIENT_SECRET` fuera del binario iOS mientras la app opera 100% offline aunque el servidor Debian esté apagado.
4. **Sin datos ficticios ocultos**: la base de datos arranca limpia con las 7 categorías reales; los datos de ejemplo solo se cargan bajo acción explícita del usuario y etiquetados como `[Demo]`.
