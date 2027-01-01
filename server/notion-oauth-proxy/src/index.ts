/**
 * PULSO — Servicio Intermediario OAuth de Notion (Zero external dependencies)
 * Diseñado para ejecutarse de forma ligera en Debian 13 (Node.js 22+).
 *
 * Responsabilidad única:
 * - Mantener `NOTION_CLIENT_SECRET` fuera del binario iOS.
 * - Intercambiar el `code` de OAuth 2.0 por el token de acceso de Notion.
 * - Ofrecer una ruta `/health` para monitoreo.
 * - Si este servidor se apaga, PULSO sigue operando 100% offline en el iPhone.
 */

import http from 'node:http';
import { pathToFileURL, URL } from 'node:url';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
const NOTION_CLIENT_ID = process.env.NOTION_CLIENT_ID ?? '';
const NOTION_CLIENT_SECRET = process.env.NOTION_CLIENT_SECRET ?? '';
const ALLOWED_REDIRECT_URIS = new Set(
  (process.env.ALLOWED_REDIRECT_URIS ?? 'pulso://auth/notion')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
);
const SHARED_KEY = process.env.PULSO_APP_SHARED_KEY ?? '';

// Rate limiting simple en memoria: máx 20 peticiones por IP cada 10 minutos
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 10 * 60_000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (now > entry.resetAt) rateBuckets.delete(key);
    }
  }
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX) return false;
  bucket.count += 1;
  return true;
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: Record<string, unknown>
): void {
  const json = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(json);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let totalSize = 0;
  const MAX_BODY_BYTES = 16 * 1024;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalSize += buf.length;
    if (totalSize > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

export function createOAuthProxyServer(): http.Server {
  return http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const parsedUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = parsedUrl.pathname;
    const clientIp =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
      req.socket.remoteAddress ??
      'unknown';

    if (method === 'GET' && pathname === '/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'pulso-notion-oauth-proxy',
        configured: Boolean(NOTION_CLIENT_ID && NOTION_CLIENT_SECRET),
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Callback opcional por HTTPS que redirige al deep link de iOS `pulso://auth/notion`
    if (method === 'GET' && pathname === '/oauth/notion/callback') {
      const code = parsedUrl.searchParams.get('code');
      const state = parsedUrl.searchParams.get('state');
      const error = parsedUrl.searchParams.get('error');

      const target = new URL('pulso://auth/notion');
      if (code) target.searchParams.set('code', code);
      if (state) target.searchParams.set('state', state);
      if (error) target.searchParams.set('error', error);

      res.writeHead(302, { Location: target.toString(), 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    if (method === 'POST' && pathname === '/oauth/notion/exchange') {
      if (!checkRateLimit(clientIp)) {
        sendJson(res, 429, { error: 'Demasiadas solicitudes. Intenta más tarde.' });
        return;
      }

      if (SHARED_KEY && req.headers['x-pulso-client'] !== SHARED_KEY) {
        sendJson(res, 401, { error: 'Cliente no autorizado.' });
        return;
      }

      if (!NOTION_CLIENT_ID || !NOTION_CLIENT_SECRET) {
        sendJson(res, 503, {
          error: 'Servidor OAuth sin credenciales de Notion configuradas.',
        });
        return;
      }

      let body: Record<string, unknown>;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        const msg = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE'
          ? 'Cuerpo demasiado grande.'
          : 'JSON inválido.';
        sendJson(res, 400, { error: msg });
        return;
      }

      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const redirectUri =
        typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';

      if (!code || !redirectUri) {
        sendJson(res, 400, { error: 'Faltan parámetros obligatorios: code y redirectUri.' });
        return;
      }

      if (!ALLOWED_REDIRECT_URIS.has(redirectUri)) {
        sendJson(res, 403, { error: 'redirectUri no permitido.' });
        return;
      }

      try {
        const basicAuth = Buffer.from(
          `${NOTION_CLIENT_ID}:${NOTION_CLIENT_SECRET}`,
          'utf8'
        ).toString('base64');

        const notionRes = await fetch('https://api.notion.com/v1/oauth/token', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
            'Notion-Version': '2022-06-28',
          },
          body: JSON.stringify({
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri,
          }),
        });

        const payload = (await notionRes.json()) as Record<string, unknown>;
        if (!notionRes.ok) {
          sendJson(res, notionRes.status, {
            error: 'Notion rechazó el intercambio de credenciales.',
            code: payload.error ?? 'oauth_exchange_failed',
          });
          return;
        }

        // Nunca registrar access_token en logs del servidor
        sendJson(res, 200, {
          accessToken: payload.access_token,
          workspaceId: payload.workspace_id,
          workspaceName: payload.workspace_name ?? 'Workspace Notion',
          botId: payload.bot_id,
        });
      } catch {
        sendJson(res, 502, {
          error: 'No se pudo contactar con la API de Notion.',
        });
      }
      return;
    }

    sendJson(res, 404, { error: 'Ruta no encontrada.' });
  });
}

// Ejecutar si es punto de entrada directo
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createOAuthProxyServer();
  server.listen(PORT, HOST, () => {
    console.log(`[PULSO OAuth Proxy] Escuchando en http://${HOST}:${PORT}`);
  });
}
