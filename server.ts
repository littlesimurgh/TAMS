import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function isSafeAwsProxyTarget(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    // Block loopback, link-local, metadata, IPv6 private/mapped, and RFC1918 private networks
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '::' ||
      host.includes(':') || // block literal IPv6 targets (mapped/private/link-local)
      /^\d+$/.test(host) || // block decimal integer IP obfuscation
      /^0x[0-9a-f]+$/i.test(host) || // block hex IP obfuscation
      host.startsWith('0.') ||
      host.startsWith('127.') ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('100.64.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const MAX_AWS_PROXY_BYTES = 2 * 1024 * 1024;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  // Server-side proxy for BMKG AWS API (avoids browser Mixed-Content & CORS errors)
  app.get('/api/aws-proxy', async (req, res) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const defaultUrl = 'http://202.90.199.132/aws-new/data/station/latest/5000000068';
    const targetUrl = isSafeAwsProxyTarget(rawTarget || defaultUrl);

    if (!targetUrl) {
      res.status(400).json({ error: 'URL target AWS tidak valid atau tidak diizinkan.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(targetUrl.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        cache: 'no-store',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'BMKG-Tardamu-QAM-Portal/1.0',
        },
      });
      clearTimeout(timer);

      if (response.status >= 300 && response.status < 400) {
        res.status(400).json({ error: 'Redirect dari URL target AWS tidak diizinkan.' });
        return;
      }

      if (!response.ok) {
        res.status(response.status).json({ error: `AWS API returned HTTP ${response.status}` });
        return;
      }

      const contentLength = Number(response.headers.get('content-length') || '0');
      if (contentLength > MAX_AWS_PROXY_BYTES) {
        res.status(413).json({ error: 'Respons dari server AWS terlalu besar.' });
        return;
      }

      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_AWS_PROXY_BYTES) {
        res.status(413).json({ error: 'Respons dari server AWS terlalu besar.' });
        return;
      }

      try {
        const json = JSON.parse(text);
        res.setHeader('Cache-Control', 'no-store');
        res.json(json);
      } catch {
        res.status(502).json({ error: 'Respons dari server AWS bukan JSON valid.' });
      }
    } catch (err) {
      clearTimeout(timer);
      const message = err instanceof Error ? err.message : 'Gagal menghubungi server AWS.';
      res.status(504).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BMKG Tardamu Portal running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
