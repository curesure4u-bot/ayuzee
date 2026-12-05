const fallback = { destination: '/store/products', scrollY: 0 };
const browseRoute = /^\/store(?:\/(?:products(?:\/[a-z0-9-]+)?|wishlist|prescriptions))?\/?$/i;

export function storeBrowseDestination(value: string | null): string | undefined {
  if (!value || value.length > 2000 || !value.startsWith('/store') || /[\\\u0000-\u0020]/.test(value)) return;
  const parsed = new URL(value, 'https://ayuzee.invalid');
  if (browseRoute.test(parsed.pathname) && value.startsWith(parsed.pathname)) return parsed.pathname + parsed.search;
}

export function readCartReturn(params: URLSearchParams) {
  const destination = storeBrowseDestination(params.get('returnTo'));
  if (!destination) return fallback;
  const scroll = params.get('returnScroll') ?? '';
  const scrollY = /^\d{1,6}$/.test(scroll) ? Number(scroll) : 0;
  return { destination, scrollY };
}

export function cartFlowPath(path: '/store/cart' | '/store/checkout', context: ReturnType<typeof readCartReturn>) {
  const params = new URLSearchParams({ returnTo: context.destination });
  if (context.scrollY) params.set('returnScroll', String(context.scrollY));
  return `${path}?${params}`;
}
