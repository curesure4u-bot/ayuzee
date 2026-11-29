import { createServer } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const account = root + 'tests/browser/accounts/accountService.fixture.ts';
const server = await createServer({
  configFile: false,
  root: root + 'tests/browser/staging',
  publicDir: root + 'public',
  cacheDir: root + 'node_modules/.vite-staging-review',
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^(?:\.\/|\.\.\/accounts\/|@\/features\/accounts\/)accountService$/, replacement: account },
      { find: '@', replacement: root + 'src' },
    ],
  },
  server: { host: '127.0.0.1', port: 4186, strictPort: true, fs: { allow: [root] } },
});
await server.listen();
console.log('Ayuzee local staging: http://127.0.0.1:4186/');
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => { await server.close(); process.exit(0); });
}
