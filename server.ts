import dotenv from 'dotenv';
dotenv.config({ override: true });
import path from 'path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { DEFAULT_APP_SEO_CONFIG } from './src/utils/seedData.ts';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.type('text/plain').send(DEFAULT_APP_SEO_CONFIG.robotsTxt);
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    res.type('application/xml').send(DEFAULT_APP_SEO_CONFIG.sitemapXml);
  });

  // Vite Middleware in Development / Static Dist in Production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in this environment; short-circuit WebSocket creation safely.
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace('const socket = options.createConnection();', 'return;')
          .replace(
            'ws.send(JSON.stringify(data));',
            'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Advice Coaching Classes server running on http://localhost:${PORT}`);
  });
  httpServer.requestTimeout = 0;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
