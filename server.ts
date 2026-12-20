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
    const host = parsed.hostname.toLowerCase();
    // Block loopback, link-local, and RFC1918 private networks
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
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
        cache: 'no-store',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'BMKG-Tardamu-QAM-Portal/1.0',
        },
      });
      clearTimeout(timer);

      if (!response.ok) {
        res.status(response.status).json({ error: `AWS API returned HTTP ${response.status}` });
        return;
      }

      const text = await response.text();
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
