// Local UI review; fictional records only. Native APIs are tested separately.
import { createServer } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const server=await createServer({configFile:false,root:root+'tests/browser/foundation',cacheDir:root+'node_modules/.vite-foundation-review',publicDir:false,plugins:[react()],resolve:{alias:{'@':root+'src'}},server:{host:'127.0.0.1',port:4185,strictPort:true,fs:{allow:[root]}}});
await server.listen();console.log('Local foundation UI review: http://127.0.0.1:4185/ (synthetic data; no hosted calls)');
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();process.exit(0);});
