# PULSO — Guía de Instalación, Desarrollo, Pruebas y Compilación iOS (Sin Mac Físico)

Esta guía documenta cómo desarrollar, probar y compilar **PULSO** para iPhone desde **Windows 11** o **Debian 13** utilizando **Expo EAS Build** (compilación en la nube de Apple sin requerir macOS local).

---

## 1. Requisitos del Entorno

- **Node.js**: v22+ o v24+ (verificado en este entorno con Node v24.11.0).
- **npm**: v10+ / v11+.
- **Expo / EAS CLI**: `npm install -g eas-cli` (o vía `npx eas-cli`).
- **Cuenta Apple Developer** (para compilar `.ipa` e instalar en tu iPhone físico vía TestFlight o distribución interna ad-hoc).
- **Cuenta gratuita de Expo** (`https://expo.dev`) para ejecutar EAS Build en la nube.

---

## 2. Instalación Local del Proyecto

```bash
git clone <tu-repositorio-pulso>
cd app_recordatorio
npm install
```

### Variables de entorno

Copia `.env.example` a `.env`:

```bash
cp .env.example .env
```

Completa únicamente valores públicos (NUNCA coloques `NOTION_CLIENT_SECRET` aquí):

```env
EXPO_PUBLIC_OAUTH_PROXY_URL=https://pulso-oauth.tu-dominio.com
EXPO_PUBLIC_NOTION_CLIENT_ID=<tu-notion-oauth-client-id>
EXPO_PUBLIC_NOTION_REDIRECT_URI=pulso://auth/notion
EXPO_PUBLIC_APP_ENV=development
```

---

## 3. Verificación de Tipos y Pruebas Automatizadas

Antes de cada compilación, ejecuta en Windows 11 o Debian 13:

```bash
# Verificación estricta TypeScript
npm run typecheck

# Suite completa de pruebas (SQLite real en memoria, offline-first, recordatorios iOS, Notion y conflictos)
npm test
```

---

## 4. Configuración de EAS Build (Compilación iOS en la Nube)

1. Inicia sesión en Expo:
   ```bash
   npx eas-cli login
   ```
2. Vincula el proyecto (esto sustituirá `REPLACE_WITH_EAS_PROJECT_ID` en `app.json`):
   ```bash
   npx eas-cli init
   ```
3. Verifica que `ios.bundleIdentifier` en `app.json` (`com.pulso.productivity`) sea único en tu cuenta de Apple Developer.

---

## 5. Compilación e Instalación en iPhone (Sin Mac)

> **Importante:** Las notificaciones locales con acciones personalizadas, `expo-sqlite` nativo y el rendimiento real a 120Hz ProMotion deben evaluarse en un **Development Build** o **Preview Build** instalado en tu iPhone, no únicamente en Expo Go.

### A. Build de desarrollo para tu iPhone físico (distribución interna)

1. Registra el UDID de tu iPhone en Expo/Apple (EAS te genera un QR que se abre en Safari desde tu iPhone):
   ```bash
   npx eas-cli device:create
   ```
2. Lanza la compilación iOS en la nube:
   ```bash
   npm run eas:dev:ios
   ```
3. Al finalizar EAS Build, escanea el código QR desde la cámara del iPhone para instalar el perfil de desarrollo de PULSO.
4. En tu PC (Windows 11 o Debian 13) ejecuta:
   ```bash
   npx expo start --dev-client
   ```

### B. Build autónomo (`preview` / `production`) para uso diario offline

Para usar PULSO todos los días sin depender del PC encendido ni de Metro:

```bash
# Instalación directa interna (ad-hoc)
npm run eas:preview:ios

# O distribución vía TestFlight (recomendado para evitar re-firmados frecuentes)
npm run eas:prod:ios
npx eas-cli submit --platform ios
```

---

## 6. Comprobación en Dispositivo Real (Checklist QA iOS)

1. **Modo avión total**: crear, editar, completar, posponer y eliminar actividades; verificar que persisten tras cerrar y reabrir la app.
2. **Recordatorios persistentes**: activar recordatorio cada 1 h en una actividad, cerrar la app completamente y verificar entrega de la notificación local.
3. **Acciones rápidas desde pantalla bloqueada**: mantener pulsada la notificación y probar *Completar* y *Posponer 30 min*; verificar cancelación inmediata de ocurrencias restantes al completar.
4. **Reinicio del iPhone**: reiniciar el dispositivo, abrir PULSO y confirmar reconciliación automática del calendario deslizante de notificaciones.
5. **Accesibilidad**: activar *Reducir movimiento* en Ajustes de iOS y comprobar que los pulsos de borde y animaciones degradan suavemente.
