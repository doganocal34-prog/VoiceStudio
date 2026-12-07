import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_SAMPLES_DIR = path.resolve(__dirname, '../../backend/assets/samples');

function resolveSafeUpstream(headerVal: string | string[] | undefined, fallback: string): string {
  const raw = typeof headerVal === 'string' ? headerVal.trim() : '';
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return fallback;
    // Block cloud link-local metadata endpoints
    if (parsed.hostname.startsWith('169.254.') || parsed.hostname === 'metadata.google.internal') {
      return fallback;
    }
    return parsed.origin;
  } catch {
    return fallback;
  }
}

function voicestudioBridgePlugin(): Plugin {
  const defaultUpstream = process.env.VOICESTUDIO_URL || 'http://127.0.0.1:3900';

  const attachMiddlewares = (middlewares: {
    use: (fn: (req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void) => void;
  }) => {
    middlewares.use((req, res, next) => {
      const rawUrl = req.url || '/';

      // 0. Direct 1-click download of standalone single-file index.html
      if (rawUrl.startsWith('/download/index.html')) {
        const standalonePath = path.resolve(__dirname, 'standalone/index.html');
        if (!fs.existsSync(standalonePath)) {
          res.statusCode = 404;
          res.end('Standalone HTML henuz olusturulmadi');
          return;
        }
        const stat = fs.statSync(standalonePath);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="index.html"');
        res.setHeader('Content-Length', String(stat.size));
        fs.createReadStream(standalonePath).pipe(res);
        return;
      }

      // 1. Serve bundled VoiceStudio sample WAVs safely without duplicating binaries
      if (rawUrl.startsWith('/repo-samples/')) {
        const rel = decodeURIComponent(rawUrl.slice('/repo-samples/'.length).split('?')[0]);
        const resolved = path.resolve(REPO_SAMPLES_DIR, rel);
        if (!resolved.startsWith(REPO_SAMPLES_DIR + path.sep) || !fs.existsSync(resolved)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ detail: 'Ornek ses dosyasi bulunamadi' }));
          return;
        }
        const stat = fs.statSync(resolved);
        if (!stat.isFile()) {
          res.statusCode = 404;
          res.end();
          return;
        }
        const ext = path.extname(resolved).toLowerCase();
        const mime =
          ext === '.wav'
            ? 'audio/wav'
            : ext === '.mp3'
              ? 'audio/mpeg'
              : ext === '.mp4'
                ? 'video/mp4'
                : 'application/octet-stream';
        res.statusCode = 200;
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        fs.createReadStream(resolved).pipe(res);
        return;
      }

      // 2. Clean health probe endpoint so browser never triggers noisy network errors
      if (rawUrl.startsWith('/vs-api/__bridge_status')) {
        const targetBase = resolveSafeUpstream(
          req.headers['x-voicestudio-upstream'],
          defaultUpstream,
        );
        let healthUrl: URL;
        try {
          healthUrl = new URL('/health', targetBase);
        } catch {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ reachable: false, upstream: targetBase, error: 'Gecersiz URL' }));
          return;
        }
        const client = healthUrl.protocol === 'https:' ? https : http;
        const probeReq = client.request(
          healthUrl,
          { method: 'GET', timeout: 1800, headers: { Accept: 'application/json' } },
          (probeRes) => {
            const chunks: Buffer[] = [];
            probeRes.on('data', (c: Buffer) => chunks.push(c));
            probeRes.on('end', () => {
              const text = Buffer.concat(chunks).toString('utf-8');
              let parsed: unknown = null;
              try {
                parsed = JSON.parse(text);
              } catch {
                parsed = text;
              }
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  reachable: (probeRes.statusCode || 500) < 500,
                  status: probeRes.statusCode || 200,
                  upstream: targetBase,
                  health: parsed,
                }),
              );
            });
          },
        );
        probeReq.on('timeout', () => {
          probeReq.destroy(new Error('timeout'));
        });
        probeReq.on('error', (err) => {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              reachable: false,
              upstream: targetBase,
              reason: err.message,
            }),
          );
        });
        probeReq.end();
        return;
      }

      // 3. Proxy /vs-api/* -> VoiceStudio backend (default http://127.0.0.1:3900)
      if (rawUrl.startsWith('/vs-api/')) {
        const targetBase = resolveSafeUpstream(
          req.headers['x-voicestudio-upstream'],
          defaultUpstream,
        );
        const forwardPath = rawUrl.slice('/vs-api'.length) || '/';
        let targetUrl: URL;
        try {
          targetUrl = new URL(forwardPath, targetBase);
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ detail: 'Gecersiz hedef VoiceStudio adresi' }));
          return;
        }

        const forwardHeaders: Record<string, string | string[]> = {};
        for (const [k, v] of Object.entries(req.headers)) {
          if (!v) continue;
          const lower = k.toLowerCase();
          if (lower === 'host' || lower === 'connection' || lower === 'x-voicestudio-upstream') {
            continue;
          }
          forwardHeaders[k] = v;
        }

        const client = targetUrl.protocol === 'https:' ? https : http;
        const upstreamReq = client.request(
          targetUrl,
          {
            method: req.method || 'GET',
            headers: forwardHeaders,
          },
          (upstreamRes) => {
            res.statusCode = upstreamRes.statusCode || 200;
            for (const [hk, hv] of Object.entries(upstreamRes.headers)) {
              if (hv !== undefined && hk.toLowerCase() !== 'transfer-encoding') {
                res.setHeader(hk, hv);
              }
            }
            upstreamRes.pipe(res);
          },
        );

        upstreamReq.on('error', (err) => {
          if (!res.headersSent) {
            res.statusCode = 503;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                detail: `VoiceStudio sunucusuna ulasilamadi (${targetBase}): ${err.message}`,
                bridge_offline: true,
              }),
            );
          }
        });

        req.pipe(upstreamReq);
        return;
      }

      next();
    });
  };

  return {
    name: 'voicestudio-bridge',
    configureServer(server) {
      attachMiddlewares(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddlewares(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), voicestudioBridgePlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
});
