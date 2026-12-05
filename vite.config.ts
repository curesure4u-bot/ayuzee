import { defineConfig, loadEnv, type Plugin } from 'vite';
import { createAdminGateway, isLoopback } from './server/admin-gateway.ts';

function localAdministration(readEnv: (name: string) => string | undefined): Plugin {
  const handle = createAdminGateway(readEnv, 'local');
  return {
    name: 'local-administration',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (incoming, outgoing, next) => {
        const path = incoming.url?.split('?')[0];
        const route = path === '/admin' || path === '/admin/login' || path === '/admin.html' || path === '/admin/api';
        const privateModule = !!path && (path.includes('/src/admin/') || path.includes('/src/store/StoreAdmin.tsx'));
        if (!route && !privateModule) return next();
        const remote = incoming.socket.remoteAddress;
        const host = incoming.headers.host ?? '';
        const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote ?? '');
        const url = new URL(incoming.url ?? '/', 'http://127.0.0.1');
        const appUrl = URL.canParse('http://' + host) ? new URL('http://' + host) : null;
        if (!loopback || !appUrl || !isLoopback(appUrl.hostname)) { outgoing.writeHead(404).end(); return; }
        if (privateModule) return next();

        if (path !== '/admin/api') {
          if (incoming.method !== 'GET' && incoming.method !== 'HEAD') { outgoing.writeHead(405).end(); return; }
          incoming.url = '/admin.html';
          return next();
        }
        if (incoming.method !== 'POST') { outgoing.writeHead(405).end(); return; }
        const chunks: Buffer[] = [];
        let size = 0;
        try {
          for await (const chunk of incoming) {
            size += chunk.length;
            if (size > 48 * 1024) { outgoing.writeHead(413).end(); return; }
            chunks.push(chunk);
          }
        } catch { if (!outgoing.destroyed) outgoing.writeHead(400).end(); return; }
        const headers = new Headers();
        for (const [name, values] of Object.entries(incoming.headers)) {
          for (const value of [values].flat()) if (typeof value === 'string') headers.append(name, value);
        }
        const request = new Request(appUrl.origin + url.pathname, {
          method: incoming.method, headers,
          body: chunks.length ? new Uint8Array(Buffer.concat(chunks)) : undefined,
        });
        const response = await handle(request);
        outgoing.writeHead(response.status, Object.fromEntries(response.headers));
        outgoing.end(await response.text());
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode === 'admin') {
    return { publicDir: false, build: { outDir: 'dist-admin', rollupOptions: { input: 'admin.html' } } };
  }
  if (command === 'build' && mode === 'admin-edge') {
    return { publicDir: false, build: {
      outDir: '.admin-edge', minify: false, target: 'es2022',
      lib: { entry: 'netlify/edge-functions/admin-origin.ts', formats: ['es'], fileName: () => 'admin-origin.mjs' },
    } };
  }
  if (command === 'serve' && mode !== 'production') {
    const env = loadEnv(mode, process.cwd(), '');
    return { plugins: [localAdministration(name => process.env[name] ?? env[name])] };
  }
  return {};
});
