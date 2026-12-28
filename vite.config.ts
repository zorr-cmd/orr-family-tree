import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const BASE_PATH = process.env.VITE_BASE_PATH || '/orr-family-tree/';

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function publicRepoDevPlugin(): Plugin {
  return {
    name: 'public-repo-dev-assets',
    configureServer(server) {
      const repoRoot = server.config.root;
      server.middlewares.use((req, res, next) => {
        if (!req.url) return next();
        const rawPath = decodeURIComponent(req.url.split('?')[0]);
        let stripped = rawPath;
        if (stripped.startsWith(BASE_PATH)) {
          stripped = '/' + stripped.slice(BASE_PATH.length);
        }
        if (
          stripped === '/' ||
          stripped === '/index.html' ||
          rawPath === BASE_PATH.replace(/\/$/, '')
        ) {
          const tpl = fs.readFileSync(path.resolve(repoRoot, 'ui-template.html'), 'utf-8');
          server.transformIndexHtml(req.url, tpl).then((html) => {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(html);
          }).catch(next);
          return;
        }
        if (!stripped.startsWith('/artifacts/') && !stripped.startsWith('/data/')) {
          return next();
        }
        const fullPath = path.resolve(repoRoot, '.' + stripped);
        if (!fullPath.startsWith(repoRoot + path.sep)) {
          return next();
        }
        try {
          const stat = fs.statSync(fullPath);
          if (!stat.isFile()) return next();
          const ext = path.extname(fullPath).toLowerCase();
          res.statusCode = 200;
          res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
          res.setHeader('Content-Length', stat.size);
          res.setHeader('Last-Modified', stat.mtime.toUTCString());
          res.setHeader('ETag', `"${stat.size}-${Math.floor(stat.mtimeMs)}"`);
          res.setHeader('Cache-Control', 'no-cache');
          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          fs.createReadStream(fullPath).pipe(res);
        } catch {
          next();
        }
      });
    },
  };
}

export default defineConfig({
  base: BASE_PATH,
  publicDir: false,
  define: {
    'import.meta.env.VITE_STATIC_SITE': JSON.stringify('true'),
  },
  plugins: [publicRepoDevPlugin(), react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: {
      ignored: ['**/data/**', '**/artifacts/**', '**/.vite-dist/**'],
    },
  },
  build: {
    outDir: '.vite-dist',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, 'ui-template.html'),
      output: {
        manualChunks: {
          'atlas-cartography': ['world-atlas/countries-50m.json', 'us-atlas/states-10m.json'],
          'd3-geo-zoom': ['d3-geo', 'd3-zoom', 'd3-selection', 'topojson-client'],
        },
      },
    },
    chunkSizeWarningLimit: 900,
  },
});
