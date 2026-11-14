import{defineConfig}from'vitest/config';
export default defineConfig({resolve:{alias:{'@':new URL('./src',import.meta.url).pathname}},test:{environment:'node',include:['tests/database/wallet.native.test.ts'],testTimeout:20000,hookTimeout:30000,fileParallelism:false}});
