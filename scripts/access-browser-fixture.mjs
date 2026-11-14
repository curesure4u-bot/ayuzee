import { createServer } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = fileURLToPath(new URL('../tests/browser/access/', import.meta.url));
const port = Number(process.env.AYUZEE_ACCESS_PREVIEW_PORT ?? 4181);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Choose a valid local access preview port.');
const server = await createServer({ configFile: false, root: fixture, cacheDir: root + 'node_modules/.vite-access-review', publicDir: false, plugins: [react()],
  resolve: { alias: [{ find: '@/features/accounts/accountService', replacement: fixture + 'accountService.fixture.ts' }, { find: '@', replacement: root + 'src' }] },
  server: { host: '127.0.0.1', port, strictPort: true, fs: { allow: [root] } } });
await server.listen();
console.log(`Synthetic role-based workspace review: http://127.0.0.1:${port}/workspace/patient`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await server.close(); process.exit(0); });
