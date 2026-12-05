import { createAdminGateway } from '../../server/admin-gateway.ts';

declare const Netlify: { env: { get(name: string): string | undefined } };

const handle = createAdminGateway(name => Netlify.env.get(name), 'protected');

export default (request: Request, context: { next: () => Promise<Response> }) =>
  handle(request, () => context.next());
