# PULSO — Despliegue del Servidor Intermediario OAuth de Notion en Debian 13

## 1. ¿Por qué existe este servicio?

Por seguridad, una aplicación móvil iOS **nunca debe incluir `NOTION_CLIENT_SECRET`** dentro de su código compilado (cualquier binario puede inspeccionarse).

El servicio en `server/notion-oauth-proxy/` tiene una única responsabilidad:
- Recibir el código temporal (`code`) que Notion entrega al autorizar la app.
- Intercambiarlo en servidor contra `https://api.notion.com/v1/oauth/token` usando `NOTION_CLIENT_ID` + `NOTION_CLIENT_SECRET`.
- Devolver el `accessToken` a PULSO para que la app lo guarde cifrado en el **Keychain de iOS** (`expo-secure-store`).

**Independencia Offline:** Si tu laptop/servidor Debian 13 está apagado:
- PULSO sigue funcionando al 100% offline (tareas, categorías, clientes, calendario, resumen diario y recordatorios locales iOS).
- Incluso la sincronización directa con la API de Notion sigue funcionando una vez que ya hayas iniciado sesión OAuth, porque el token vive de forma segura en el Keychain de tu iPhone.
- El servidor intermediario solo es necesario en el momento de conectar o reconectar OAuth.

---

## 2. Crear la Integración Pública OAuth en Notion

1. Ve a `https://www.notion.so/profile/integrations` y crea una nueva integración de tipo **Public**.
2. Habilita capacidades:
   - **Read content**
   - **Update content**
   - **Insert content**
3. En **Redirect URIs**, añade:
   - `pulso://auth/notion`
   - (Opcional si usas callback HTTPS) `https://pulso-oauth.tu-dominio.com/oauth/notion/callback`
4. Copia:
   - **OAuth client ID** → va en `.env` del servidor **y** en `EXPO_PUBLIC_NOTION_CLIENT_ID` de la app móvil.
   - **OAuth client secret** → va **EXCLUSIVAMENTE** en `/opt/pulso-oauth-proxy/.env` del servidor Debian 13.

---

## 3. Despliegue en Debian 13

El proxy no requiere dependencias externas de npm (usa únicamente módulos nativos de Node.js 22+).

```bash
# 1. Crear usuario de sistema sin shell
sudo useradd --system --home /opt/pulso-oauth-proxy --shell /usr/sbin/nologin pulso

# 2. Copiar archivos del proxy
sudo mkdir -p /opt/pulso-oauth-proxy
sudo cp -r server/notion-oauth-proxy/* /opt/pulso-oauth-proxy/

# 3. Configurar secretos (solo lectura para el usuario pulso)
sudo cp /opt/pulso-oauth-proxy/.env.example /opt/pulso-oauth-proxy/.env
sudo nano /opt/pulso-oauth-proxy/.env
sudo chown -R pulso:pulso /opt/pulso-oauth-proxy
sudo chmod 600 /opt/pulso-oauth-proxy/.env

# 4. Instalar y arrancar servicio systemd
sudo cp /opt/pulso-oauth-proxy/deploy/pulso-oauth.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pulso-oauth.service

# 5. Verificar salud local
curl http://127.0.0.1:8787/health
```

### Proxy Inverso con HTTPS (Nginx / Certbot)

Usa `server/notion-oauth-proxy/deploy/nginx.conf` como plantilla para exponer el servicio exclusivamente por HTTPS (TLS) en tu dominio o túnel privado (ej. Tailscale Funnel / Cloudflare Tunnel / Nginx + Let's Encrypt).

---

## 4. Medidas de Seguridad Implementadas

- **Zero secret exposure**: `NOTION_CLIENT_SECRET` nunca sale del servidor Debian.
- **Allowlist estricta de `redirectUri`**: bloquea ataques de open-redirect (`403`).
- **Rate limiting por IP**: máximo 20 intercambios cada 10 minutos (`429`).
- **Límite de tamaño de payload**: 16 KB máximo (`400`).
- **Hardening systemd**: `NoNewPrivileges=true`, `ProtectSystem=strict`, `ProtectHome=true`, `PrivateTmp=true`.
- **No logging de tokens**: los tokens de acceso nunca se imprimen en stdout ni en logs.
