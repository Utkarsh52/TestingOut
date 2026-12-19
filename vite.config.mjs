import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

function receptionTrailingSlashPlugin() {
  const redirect = (req, res, next) => {
    const rawUrl = req.url || '';
    const [pathname, search = ''] = rawUrl.split('?');
    if (pathname === '/reception') {
      res.statusCode = 301;
      res.setHeader('Location', `/reception/${search ? `?${search}` : ''}`);
      res.end();
      return;
    }
    next();
  };
  return {
    name: 'reception-trailing-slash',
    configureServer(server) {
      server.middlewares.use(redirect);
    },
    configurePreviewServer(server) {
      server.middlewares.use(redirect);
    },
  };
}

export default defineConfig({
  plugins: [receptionTrailingSlashPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        reception: resolve(__dirname, 'reception/index.html'),
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
