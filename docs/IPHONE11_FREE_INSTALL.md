# PULSO — Instalar en iPhone 11 desde Windows 11 (Sin Mac y con Apple ID Gratuito)

Esta guía te permite compilar **PULSO** gratis en la nube (GitHub Actions `macos-15`) e instalarlo como **app nativa autónoma 100% offline y con internet normal** en tu **iPhone 11**, usando únicamente tu **PC con Windows 11** y tu **Apple ID gratuito**.

---

## Resumen del flujo

1. Subes este proyecto a un repositorio privado en tu cuenta gratuita de **GitHub**.
2. Ejecutas el workflow automático **Build PULSO iOS (.ipa)** → GitHub compila `PULSO-unsigned.ipa` en un Mac en la nube (sin costo dentro de la cuota gratuita).
3. Descargas el archivo `PULSO-unsigned.ipa` en tu **Windows 11**.
4. Lo firmas e instalas en tu **iPhone 11** usando **Sideloadly** (recomendado en Windows 11) o **AltStore**, con renovación automática por red local (Ethernet + Wi-Fi 5 GHz).

---

## Paso 1 — Subir el proyecto a GitHub

1. Crea un repositorio nuevo (puede ser **Private**) en https://github.com/new (por ejemplo: `pulso-app`).
2. En PowerShell dentro de `c:\Users\Manuel_MV\Documents\app_recordatorio`, conecta tu repositorio y sube el código:

```powershell
git remote add origin https://github.com/<TU_USUARIO>/pulso-app.git
git branch -M main
git push -u origin main
```

---

## Paso 2 — Compilar `PULSO-unsigned.ipa` en la nube

1. Abre tu repositorio en GitHub y entra a la pestaña **Actions**.
2. En el menú izquierdo selecciona **Build PULSO iOS (.ipa)**.
3. Pulsa **Run workflow** (botón a la derecha):
   - *(Opcional)* Si ya tienes tu proxy OAuth de Notion en Debian 13, escribe su URL HTTPS y tu `EXPO_PUBLIC_NOTION_CLIENT_ID`. Si aún no lo configuras, déjalo por defecto: la app funciona 100% offline y podrás configurar la URL del proxy luego desde **Ajustes** dentro de PULSO.
4. Espera entre **10 y 18 minutos** mientras GitHub compila React Native + Expo + CocoaPods + Xcode en `macos-15`.
5. Al terminar en verde, baja hasta la sección **Artifacts** y descarga **`PULSO-iPhone11-IPA`** (descomprime el `.zip` para obtener **`PULSO-unsigned.ipa`**).

---

## Paso 3 — Preparar Windows 11 (solo una vez)

Instala **iTunes (versión clásica de Apple, NO Microsoft Store)** y **iCloud (versión clásica de Apple)** o los drivers de Apple Mobile Device Support para que Windows reconozca el iPhone 11 por USB y Wi-Fi:

1. Descarga **Sideloadly (64-bit para Windows)** desde su sitio oficial: https://sideloadly.io/
2. Instala **iTunes para Windows (descarga directa de Apple, no Microsoft Store)** si aún no lo tienes.
3. Conecta tu **iPhone 11 por cable USB** a tu PC, pulsa **Confiar** en la pantalla del iPhone e ingresa tu código de desbloqueo.
4. Abre iTunes, selecciona el icono de tu iPhone 11 y marca la casilla **"Sincronizar con este iPhone mediante Wi-Fi"** → pulsa **Aplicar**.
5. Verifica en Windows 11 que tu conexión Ethernet esté en perfil **Red privada** (*Configuración → Red e internet → Ethernet → Red privada*).

---

## Paso 4 — Instalar PULSO en tu iPhone 11 con Sideloadly

1. Abre **Sideloadly** en Windows 11 (con el iPhone 11 conectado por USB la primera vez).
2. Arrastra el archivo **`PULSO-unsigned.ipa`** al recuadro de IPA en Sideloadly.
3. Verifica que en **iDevice** aparezca tu **iPhone 11**.
4. Escribe tu **Apple ID** (tu correo de Apple gratuito).
5. Haz clic en **Advanced Options** y asegúrate de tener marcada la opción de firma automática (Sideloadly ajusta el Bundle ID a tu Personal Team automáticamente).
6. Pulsa **Start** (la primera vez te pedirá la contraseña de tu Apple ID y el código de 6 dígitos de autenticación de dos factores que llega a tu iPhone).
7. En ~30–60 segundos verás **`Done`** y aparecerá el icono **Obsidian Glass de PULSO** en la pantalla de inicio de tu iPhone 11.

---

## Paso 5 — Autorizar PULSO en tu iPhone 11 (solo una vez)

1. En tu iPhone 11 ve a **Ajustes → General → VPN y gestión de dispositivos** → toca tu **Apple ID** → pulsa **Confiar**.
2. En iOS 16+, activa el **Modo de desarrollador**:
   - **Ajustes → Privacidad y seguridad → Modo de desarrollador → Activar** (el iPhone se reiniciará una vez y te pedirá confirmar).
3. Abre **PULSO** en tu iPhone 11 y acepta el permiso de **Notificaciones** para activar tus recordatorios persistentes locales y el resumen diario.

---

## Paso 6 — Renovación automática cada 7 días (sin cables)

1. En Sideloadly (Windows 11), abre el icono de **Sideloadly Daemon** en la bandeja del sistema (junto al reloj de Windows) y verifica que **PULSO** tenga activado **Auto-Refresh**.
2. Mientras tu PC (por Ethernet) y tu iPhone 11 (en Wi-Fi 5 GHz del mismo router) coincidan encendidos al menos una vez cada 7 días, **Sideloadly renueva la firma automáticamente por red local sin cables y sin perder ningún dato de SQLite**.

---

## Alternativa Recomendada si tu Laptop Debian 13 tiene USB-C (SideStore + `iloader` — Sin depender del PC cada 7 días)

Si tu PC de escritorio no tiene puerto USB-C pero tu **laptop con Debian 13 sí tiene USB-C**, usar **SideStore** desde Debian 13 es incluso más cómodo porque después de la instalación inicial **la renovación cada 7 días se hace directo desde el propio iPhone 11 (sin PC encendida y sin cable)**:

### 1. En Debian 13 (una sola vez por cable USB-C)
```bash
sudo apt update
sudo apt install -y usbmuxd libimobiledevice-utils
```
1. Conecta tu **iPhone 11** a la laptop Debian 13 con tu cable **USB-C a Lightning** y pulsa **Confiar** en la pantalla del iPhone.
2. Descarga la última versión para Linux de **`iloader`** (la herramienta oficial recomendada por SideStore) desde:
   https://github.com/nab138/iloader/releases/latest
3. Dale permisos de ejecución y ábrelo (por ejemplo con el AppImage):
   ```bash
   chmod +x iloader-*.AppImage
   ./iloader-*.AppImage
   ```
4. En `iloader`, selecciona tu **iPhone 11**, inicia sesión con tu **Apple ID gratuito** y haz clic en **Install SideStore** (esto instala SideStore y genera el archivo de emparejamiento automáticamente).

### 2. En tu iPhone 11
1. Ve a **Ajustes → General → VPN y gestión de dispositivos** → toca tu Apple ID → **Confiar**.
2. Ve a **Ajustes → Privacidad y seguridad → Modo de desarrollador** → **Activar** (el iPhone se reinicia una vez).
3. Instala **LocalDevVPN** (gratis en la App Store), ábrelo y pulsa **Connect**.
4. Descarga **`PULSO-unsigned.ipa`** desde GitHub Actions Artifacts (directamente desde Safari en el iPhone 11 o pásalo por AirDrop/Telegram/Drive).
5. Abre **SideStore** → pestaña **My Apps** → botón **`+`** → selecciona **`PULSO-unsigned.ipa`**.
6. SideStore firma e instala **PULSO** directamente en tu pantalla de inicio. Para renovar cada 7 días, basta con activar **LocalDevVPN** unos segundos en tu iPhone y pulsar **Refresh** en SideStore desde cualquier Wi-Fi (sin necesidad de encender la PC ni la laptop).

---

## Qué funciona en tu iPhone 11 con esta instalación

- Base de datos local **SQLite** 100% offline.
- **Notificaciones locales persistentes** (`08:00 / 12:00 / 16:00 / 20:00`) con acciones rápidas (*Completar*, *Posponer 30 min*, *Abrir*) incluso con la app cerrada y sin internet.
- **Resumen diario y semanal** local.
- **Conexión normal a internet** para OAuth con Notion (vía tu servidor Debian 13) y sincronización bidireccional cuando haya red.
- **Liquid Glass nativo (`BlurView`)**, animaciones Reanimated 4 en UI thread, feedback háptico iOS y gestos *Swipe-to-Complete / Swipe-to-Snooze*.
