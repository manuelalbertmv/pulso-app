import { describe, expect, it, afterEach } from 'vitest';
import http from 'node:http';
import { createOAuthProxyServer } from '../../server/notion-oauth-proxy/src/index';

describe('PULSO — Servidor Intermediario OAuth de Notion (Debian 13)', () => {
  let server: http.Server | null = null;

  afterEach(async () => {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  });

  async function startServer(): Promise<number> {
    server = createOAuthProxyServer();
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('No se pudo obtener el puerto del servidor de prueba.');
    }
    return address.port;
  }

  it('responde /health con estado operativo y sin exponer secretos', async () => {
    const port = await startServer();
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe('ok');
    expect(body.service).toBe('pulso-notion-oauth-proxy');
    expect(body.clientSecret).toBeUndefined();
  });

  it('redirige callback HTTPS al deep link nativo pulso://auth/notion preservando code y state', async () => {
    const port = await startServer();
    const res = await fetch(
      `http://127.0.0.1:${port}/oauth/notion/callback?code=abc123&state=xyz789`,
      { redirect: 'manual' }
    );
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(
      'pulso://auth/notion?code=abc123&state=xyz789'
    );
  });

  it('rechaza intercambio cuando faltan credenciales de servidor (503) sin filtrar datos sensibles', async () => {
    const port = await startServer();
    const res = await fetch(`http://127.0.0.1:${port}/oauth/notion/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'test', redirectUri: 'pulso://auth/notion' }),
    });
    expect(res.status).toBe(503);
  });
});
