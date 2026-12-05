import { createStorePaymentsHandler } from './handler.ts';

Deno.serve(createStorePaymentsHandler(name => Deno.env.get(name)));
