import { defineConfig } from 'vitest/config';
export default defineConfig({test:{environment:'node',include:['tests/database/community.native.test.ts'],testTimeout:30000,hookTimeout:60000,fileParallelism:false},resolve:{alias:{'@':new URL('./src',import.meta.url).pathname}}});
