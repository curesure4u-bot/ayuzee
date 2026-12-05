import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, BadgeCheck, ChevronDown, ChevronLeft, ChevronRight, CircleAlert,
  Heart, Leaf, LoaderCircle, Minus, Package, Plus, SearchX, ShoppingBag, SlidersHorizontal, X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { maxQuantity, storeMoney, type StoreProduct } from './types';
import './storefront.css';

export interface StorefrontProps {
  products: StoreProduct[];
  loading: boolean;
  error: boolean;
  retry: () => void;
  search: string;
  onSearchChange: (value: string) => void;
  onAdd: (product: StoreProduct, quantity?: number) => void;
  pendingVariantId?: string;
  cartBusy?: boolean;
  cartOpen?: boolean;
  quickViewCartProblem?: string;
  onWishlist: (product: StoreProduct) => void;
  wishlist: ReadonlySet<string>;
}

type ProductActions = Pick<StorefrontProps, 'wishlist' | 'onWishlist' | 'onAdd' | 'pendingVariantId' | 'cartBusy'>;

const browsePath = '/store/products';
const pageSize = 12;
const detailBreakpoint = '(min-width: 76rem)';
const restrictionLabel = (product: StoreProduct) => {
  switch (product.purchaseEligibility) {
    case 'manual_verification': return 'Manual verification required';
    case 'restricted': return 'Restricted from online sale';
    case 'unavailable': return 'Temporarily unavailable';
    case 'prescription_required': return 'Prescription required';
    default: return 'Purchase verification required';
  }
};
const groups = [
  { key: 'category', label: 'Category' },
  { key: 'brand', label: 'Brand' },
  { key: 'manufacturer', label: 'Manufacturer' },
  { key: 'formulation', label: 'Formulation' },
  { key: 'packSize', label: 'Pack size' },
] as const;
const filterKeys = [...groups.map(group => group.key), 'stock', 'featured', 'eligibility', 'min', 'max'];
const sortOptions = [
  { value: 'default', label: 'Relevance' }, { value: 'featured', label: 'Featured first' },
  { value: 'low', label: 'Price: low to high' }, { value: 'high', label: 'Price: high to low' },
  { value: 'name', label: 'Name: A to Z' },
];

function productPath(product: StoreProduct, params?: URLSearchParams) {
  return `${browsePath}/${encodeURIComponent(product.slug)}${params?.size ? `?${params}` : ''}`;
}

function productList(products: StoreProduct[]) {
  const unique = new Map<string, StoreProduct>();
  for (const product of products) {
    const current = unique.get(product.slug);
    if (!current || !current.available && product.available) unique.set(product.slug, product);
  }
  return [...unique.values()];
}

function imagePath(value?: string) {
  return value && /^\/(?:images|assets)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(?:avif|jpe?g|png|webp)$/iu.test(value) ? value : undefined;
}

function ProductImage({ product, hero = false }: { product?: StoreProduct; hero?: boolean }) {
  const source = imagePath(product?.image);
  return <div className={`store-product-image${hero ? ' store-hero-image' : ''}`}>
    <span aria-hidden="true">{hero ? <Leaf size={62} strokeWidth={1.25} /> : <Package size={34} strokeWidth={1.45} />}</span>
    {source && <img key={source} src={source} alt={product?.name ?? ''} decoding="async" loading={hero ? 'eager' : 'lazy'}
      onError={event => { event.currentTarget.hidden = true; }} />}
  </div>;
}

function StoreState({ loading, error, retry, empty, children }: Pick<StorefrontProps, 'loading' | 'error' | 'retry'> & {
  empty?: string;
  children?: ReactNode;
}) {
  if (loading) return <div className="store-state" role="status">
    <span>Loading products…</span>
    <div className="store-skeleton-grid" aria-hidden="true">{[0, 1, 2, 3].map(number => <div className="skeleton" key={number} />)}</div>
  </div>;
  if (error) return <div className="store-state" role="alert">
    <CircleAlert size={25} aria-hidden="true" /><h2>Couldn’t load products</h2>
    <p>Check your connection and try again.</p><button className="button button-secondary" type="button" onClick={retry}>Try again</button>
  </div>;
  return empty ? <div className="store-state"><SearchX size={27} aria-hidden="true" /><p>{empty}</p>{children}</div> : null;
}

function Stock({ product }: { product: StoreProduct }) {
  if (product.restricted) return null;
  const status = product.available ? 'In stock' : 'Out of stock';
  return <span className="store-stock" data-stock={product.available}>{status}</span>;
}

function WishlistButton({ product, wishlist, onWishlist }: Pick<StorefrontProps, 'wishlist' | 'onWishlist'> & { product: StoreProduct }) {
  const saved = wishlist.has(product.variantId);
  return <button className="store-wishlist-button" type="button" aria-label={`Save ${product.name} to wishlist`}
    aria-pressed={saved} onClick={() => onWishlist(product)}><Heart size={19} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" /></button>;
}

function ProductCard({ product, active = false, open, route, ...actions }: ProductActions & {
  product: StoreProduct;
  active?: boolean;
  open?: (event: MouseEvent<HTMLAnchorElement>, product: StoreProduct) => void;
  route?: string;
}) {
  const href = route ?? productPath(product);
  const pending = actions.pendingVariantId === product.variantId;
  function preview(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !open) return;
    event.preventDefault();
    open(event, product);
  }
  return <article className="store-product-card" data-active={active || undefined}>
    <div className="store-card-media">
      <Link to={href} onClick={preview} tabIndex={-1} aria-label={`View ${product.name}`}><ProductImage product={product} /></Link>
      <WishlistButton product={product} wishlist={actions.wishlist} onWishlist={actions.onWishlist} />
      {product.restricted && <span className="store-card-restricted">{restrictionLabel(product)}</span>}
    </div>
    <div className="store-card-body">
      <p className="store-card-brand">{product.brand || product.manufacturer}</p>
      <h3><Link to={href} onClick={preview} aria-current={active ? 'true' : undefined}>{product.name}</Link></h3>
      <p className="store-card-pack">{[product.formulation, product.packSize].filter(Boolean).join(' · ')}</p>
      <div className="store-card-footer">
        <div><strong className="store-price">{storeMoney(product.priceMinor, product.currency)}</strong><Stock product={product} /></div>
        {product.restricted
          ? <Link className="button button-secondary store-card-add" to={href} onClick={preview}>Details <ChevronRight size={16} aria-hidden="true" /></Link>
          : <button className="button button-primary store-card-add store-add-button" type="button"
            disabled={!pending && (!product.available || actions.cartBusy)} aria-disabled={pending || undefined}
            aria-busy={pending || undefined} aria-label={`${pending ? 'Adding' : 'Add'} ${product.name} to cart`}
            onClick={() => { if (!pending && !actions.cartBusy && product.available && !product.restricted) actions.onAdd(product, 1); }}>
            {pending ? <>Adding… <LoaderCircle size={16} aria-hidden="true" /></> : <>Add <Plus size={16} aria-hidden="true" /></>}
          </button>}
      </div>
    </div>
  </article>;
}

function listOf(products: StoreProduct[], key: typeof groups[number]['key']) {
  return [...new Set(products.map(product => product[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function StoreBreadcrumb({ detail }: { detail: string }) {
  return <nav className="store-breadcrumbs" aria-label="Breadcrumb"><Link to="/store">Store</Link><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{detail}</span></nav>;
}

export function StoreHomepage(props: StorefrontProps) {
  const available = props.loading || props.error ? [] : productList(props.products);
  const featured = available.filter(product => product.featured);
  const hero = featured.find(product => imagePath(product.image)) ?? available.find(product => imagePath(product.image));
  const categories = listOf(available, 'category');
  const brands = listOf(available, 'brand');
  const manufacturers = brands.length ? [] : listOf(available, 'manufacturer');

  return <div className="storefront-width store-homepage">
    <section className="store-home-hero" aria-labelledby="store-home-title">
      <div className="store-hero-copy">
        <h1 id="store-home-title">Nature meets everyday wellness.</h1>
        <p>Explore the Ayuzee collection and compare products by formulation, pack size and manufacturer.</p>
        <Link className="button button-primary" to={browsePath}>Shop the collection <ArrowRight size={18} aria-hidden="true" /></Link>
      </div>
      <ProductImage product={hero} hero />
    </section>
    {(props.loading || props.error || !available.length) && <StoreState {...props} empty="No products have been published yet." />}
    {categories.length > 0 && <section aria-labelledby="store-categories-title">
      <div className="store-section-heading"><h2 id="store-categories-title">Shop by category</h2><Link to={browsePath}>All products <ArrowRight size={16} aria-hidden="true" /></Link></div>
      <ul className="store-home-categories" role="list">{categories.map(category => <li key={category}>
        <Link to={`${browsePath}?${new URLSearchParams({ category })}`}><span><Package size={19} aria-hidden="true" /></span>{category}<ChevronRight size={17} aria-hidden="true" /></Link>
      </li>)}</ul>
    </section>}
    {featured.length > 0 && <section aria-labelledby="store-featured-title">
      <div className="store-section-heading"><h2 id="store-featured-title">Featured products</h2><Link to={`${browsePath}?featured=1`}>View featured <ArrowRight size={16} aria-hidden="true" /></Link></div>
      <ul className="store-product-grid" role="list">{featured.slice(0, 8).map(product => <li key={product.slug}><ProductCard product={product} {...props} /></li>)}</ul>
    </section>}
    {(brands.length > 0 || manufacturers.length > 0) && <section aria-labelledby="store-brands-title">
      <div className="store-section-heading"><h2 id="store-brands-title">Browse by {brands.length ? 'brand' : 'manufacturer'}</h2></div>
      <ul className="store-brand-list" role="list">{(brands.length ? brands : manufacturers).map(brand => <li key={brand}>
        <Link to={`${browsePath}?${new URLSearchParams({ [brands.length ? 'brand' : 'manufacturer']: brand })}`}>{brand}<ChevronRight size={16} aria-hidden="true" /></Link>
      </li>)}</ul>
    </section>}
    <section className="store-home-info" aria-labelledby="store-rx-title">
      <span className="store-home-info-icon" aria-hidden="true"><BadgeCheck size={26} /></span>
      <div><h2 id="store-rx-title">Prescription-linked shopping</h2><p>Some products require a verified prescription. View the product’s purchase requirements before ordering.</p></div>
      <Link className="button button-secondary" to="/store/prescriptions">Prescription information <ArrowRight size={17} aria-hidden="true" /></Link>
    </section>
  </div>;
}

function useDesktopDetail() {
  const [wide, setWide] = useState(() => window.matchMedia?.(detailBreakpoint)?.matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(detailBreakpoint);
    if (!media) return;
    const update = () => setWide(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  return wide;
}

function StoreSheet({ title, onClose, paused = false, children }: {
  title: string; onClose: () => void; paused?: boolean; children: ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const nativeDialog = useRef(false);
  useEffect(() => {
    const panel = dialog.current;
    const previous = document.activeElement;
    if (!panel) return;
    nativeDialog.current = typeof panel.showModal === 'function';
    if (nativeDialog.current) panel.showModal();
    else panel.setAttribute('open', '');
    close.current?.focus({ preventScroll: true });
    return () => {
      if (panel.open && typeof panel.close === 'function') panel.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (paused || event.defaultPrevented || !(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    if (event.key === 'Escape' && !nativeDialog.current) { event.preventDefault(); onClose(); }
  }
  return <dialog className="store-sheet" aria-modal="true" aria-labelledby={id} ref={dialog} onKeyDown={onKeyDown}
    onCancel={event => {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      if (!paused) onClose();
    }}>
    <div className="store-sheet-heading"><h2 id={id}>{title}</h2><button className="store-close" ref={close} aria-label={`Close ${title.toLowerCase()}`} type="button" onClick={onClose}><X size={22} aria-hidden="true" /></button></div>
    {children}
  </dialog>;
}

function priceValue(value: string | null) {
  if (!value || !/^\d+(?:\.\d{1,2})?$/u.test(value)) return undefined;
  const minor = Math.round(Number(value) * 100);
  return Number.isSafeInteger(minor) ? minor : undefined;
}

function Filters({ products, params, change, clear }: {
  products: StoreProduct[];
  params: URLSearchParams;
  change: (key: string, value: string, multiple?: boolean) => void;
  clear: () => void;
}) {
  const currencies = new Set(products.map(product => product.currency));
  const active = filterKeys.some(key => params.has(key));
  const radioGroup = useId();
  return <div className="store-filter-content">
    <div className="store-filter-label"><strong>Filter by</strong>{active && <button className="store-text-action" type="button" onClick={clear}>Clear all</button>}</div>
    {groups.map(({ key, label }) => {
      const options = listOf(products, key);
      const selected = params.getAll(key);
      if (!options.length && !selected.length) return null;
      return <details className="store-filter-group" key={key} open={key === 'category' || selected.length > 0 || undefined}>
        <summary>{label}{selected.length > 0 && <span>({selected.length})</span>}<ChevronDown size={16} aria-hidden="true" /></summary>
        <fieldset aria-label={label}>{[...new Set([...options, ...selected])].map(value => <label key={value}>
          <input type="checkbox" checked={selected.includes(value)} onChange={() => change(key, value, true)} /><span>{value}</span>
        </label>)}</fieldset>
      </details>;
    })}
    <details className="store-filter-group" open>
      <summary>Availability<ChevronDown size={16} aria-hidden="true" /></summary>
      <fieldset aria-label="Availability"><label><input type="checkbox" checked={params.get('stock') === '1'}
        onChange={event => change('stock', event.target.checked ? '1' : '')} /><span>In-stock products</span></label></fieldset>
    </details>
    <details className="store-filter-group" open>
      <summary>Purchase eligibility<ChevronDown size={16} aria-hidden="true" /></summary>
      <fieldset aria-label="Purchase eligibility">
        {[[ '', 'All products'], ['general', 'General sale'], ['prescription', 'Prescription required']].map(([value, name]) => <label key={value}>
          <input type="radio" name={radioGroup} checked={(params.get('eligibility') ?? '') === value} onChange={() => change('eligibility', value)} /><span>{name}</span>
        </label>)}
      </fieldset>
    </details>
    {currencies.size === 1 && <details className="store-filter-group" open={params.has('min') || params.has('max') || undefined}>
      <summary>Price <span>({[...currencies][0]})</span><ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="store-price-range">
        {(['min', 'max'] as const).map(key => <label key={key}>{key === 'min' ? 'Minimum' : 'Maximum'}
          <input type="number" min="0" step="0.01" inputMode="decimal" value={params.get(key) ?? ''} onChange={event => change(key, event.target.value)} />
        </label>)}
      </div>
    </details>}
  </div>;
}

function filterProducts(products: StoreProduct[], params: URLSearchParams, priceComparable: boolean) {
  const minimum = priceComparable ? priceValue(params.get('min')) : undefined;
  const maximum = priceComparable ? priceValue(params.get('max')) : undefined;
  const matches = products.filter(product => {
    return groups.every(({ key }) => {
      const selected = params.getAll(key);
      return !selected.length || selected.includes(product[key]);
    }) && (params.get('stock') !== '1' || product.available)
      && (params.get('featured') !== '1' || product.featured)
      && (params.get('eligibility') !== 'general' || !product.restricted)
      && (params.get('eligibility') !== 'prescription' || product.purchaseEligibility === 'prescription_required')
      && (minimum === undefined || product.priceMinor >= minimum)
      && (maximum === undefined || product.priceMinor <= maximum);
  });
  const sort = params.get('sort');
  const ordered = productList(matches);
  if (priceComparable && sort === 'low') ordered.sort((a, b) => a.priceMinor - b.priceMinor);
  if (priceComparable && sort === 'high') ordered.sort((a, b) => b.priceMinor - a.priceMinor);
  if (sort === 'featured') ordered.sort((a, b) => Number(b.featured) - Number(a.featured));
  if (sort === 'name') ordered.sort((a, b) => a.name.localeCompare(b.name));
  return ordered;
}

export function ProductCatalogue(props: StorefrontProps) {
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const wide = useDesktopDetail();
  const opener = useRef<HTMLAnchorElement | null>(null);
  const close = useRef<HTMLButtonElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const priceComparable = new Set(props.products.map(product => product.currency)).size <= 1;
  const options = sortOptions.filter(option => priceComparable || !['low', 'high'].includes(option.value));
  const sort = options.find(option => option.value === params.get('sort'))?.value ?? 'default';
  const results = filterProducts(props.products, params, priceComparable);
  const selected = params.get('product');
  const selectedVariant = params.get('sku') ?? undefined;
  const quick = props.loading || props.error ? [] : props.products.filter(product => product.slug === selected);
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
  const hasFilters = filterKeys.some(key => params.has(key));
  const activeToolbar = params.get('featured') === '1' ? 'featured' : params.get('stock') === '1' ? 'stock' : '';

  useEffect(() => { if (selected && wide && quick.length > 0) close.current?.focus({ preventScroll: true }); }, [selected, wide, quick.length]);
  useEffect(() => {
    if (!filtersOpen) return;
    const media = window.matchMedia?.('(min-width: 62rem)');
    const closeAtDesktop = () => { if (media?.matches) setFiltersOpen(false); };
    media?.addEventListener?.('change', closeAtDesktop);
    return () => media?.removeEventListener?.('change', closeAtDesktop);
  }, [filtersOpen]);
  useEffect(() => {
    if (!selected && opener.current?.isConnected) {
      opener.current.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [selected]);

  function filterChange(key: string, value: string, multiple = false) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (multiple) {
        const values = next.getAll(key);
        next.delete(key);
        for (const option of values.includes(value) ? values.filter(option => option !== value) : [...values, value]) next.append(key, option);
      } else if (value) next.set(key, value);
      else next.delete(key);
      next.delete('page');
      return next;
    }, { preventScrollReset: true });
  }

  function clear() {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      for (const key of [...filterKeys, 'page']) next.delete(key);
      return next;
    }, { preventScrollReset: true });
  }

  function toolbar(key: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      for (const filter of ['stock', 'featured', 'page']) next.delete(filter);
      if (key) next.set(key, '1');
      return next;
    }, { preventScrollReset: true });
  }

  function openQuick(event: MouseEvent<HTMLAnchorElement>, product: StoreProduct) {
    opener.current = event.currentTarget;
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('product', product.slug);
      next.set('sku', product.variantId);
      return next;
    }, { preventScrollReset: true });
  }

  function closeQuick() {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.delete('product');
      next.delete('sku');
      return next;
    }, { preventScrollReset: true, replace: true });
  }

  function movePage(value: number) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (value > 1) next.set('page', String(value));
      else next.delete('page');
      return next;
    }, { preventScrollReset: true });
    resultHeading.current?.focus();
  }

  const parentParams = new URLSearchParams(params);
  parentParams.delete('product');
  parentParams.delete('sku');
  const filter = { products: props.products, params, change: filterChange, clear };

  return <div className="storefront-width store-catalogue">
    <StoreBreadcrumb detail="All products" />
    <div className="store-catalogue-intro"><h1>Explore our collection.</h1><p>Browse by category, formulation or manufacturer.</p></div>
    <div className="store-catalogue-layout" data-quick={quick.length > 0 && wide || undefined}>
      <aside className="store-filter-sidebar" aria-label="Product filters"><h2><SlidersHorizontal size={19} aria-hidden="true" />Filters</h2><Filters {...filter} /></aside>
      <section className="store-results" aria-label="Catalogue results">
        <div className="store-results-toolbar">
          <div className="store-toolbar-tags" aria-label="Quick filters">{[['', 'All products'], ['stock', 'In stock'], ['featured', 'Featured']].map(([key, name]) =>
            <button key={key} type="button" aria-pressed={activeToolbar === key} onClick={() => toolbar(key)}>{name}</button>)}</div>
          <div className="store-toolbar-controls">
            <button className="button button-secondary store-filter-trigger" type="button" onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={16} aria-hidden="true" />Filters{hasFilters && <span className="visually-hidden"> applied</span>}</button>
            <label><span className="visually-hidden">Sort products</span><select value={sort} onChange={event => filterChange('sort', event.target.value === 'default' ? '' : event.target.value)}>
              {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select></label>
          </div>
        </div>
        <h2 className="store-result-heading" ref={resultHeading} tabIndex={-1} aria-live="polite">
          {props.loading || props.error ? 'Products' : `${results.length} ${results.length === 1 ? 'product' : 'products'}${props.search ? ` matching “${props.search}”` : ''}`}
        </h2>
        {hasFilters && <ul className="store-filter-chips" role="list" aria-label="Applied filters">
          {groups.flatMap(({ key, label }) => params.getAll(key).map(value => <li key={`${key}/${value}`}>
            <button type="button" aria-label={`Remove ${label}: ${value}`} onClick={() => filterChange(key, value, true)}>{value}<X size={14} aria-hidden="true" /></button>
          </li>))}
          {params.get('eligibility') && <li><button type="button" onClick={() => filterChange('eligibility', '')}>{params.get('eligibility') === 'general' ? 'General sale' : 'Prescription required'}<X size={14} aria-hidden="true" /></button></li>}
          {params.get('min') && <li><button type="button" onClick={() => filterChange('min', '')}>Minimum {params.get('min')}<X size={14} aria-hidden="true" /></button></li>}
          {params.get('max') && <li><button type="button" onClick={() => filterChange('max', '')}>Maximum {params.get('max')}<X size={14} aria-hidden="true" /></button></li>}
          <li><button type="button" className="store-text-action" onClick={clear}>Clear filters</button></li>
        </ul>}
        {props.loading || props.error || !results.length ? <StoreState {...props} empty={props.search || hasFilters ? 'No products match these filters.' : 'No products have been published yet.'}>
          {hasFilters && <button className="button button-secondary" type="button" onClick={clear}>Clear filters</button>}
          {props.search && <button className="button button-secondary" type="button" onClick={() => props.onSearchChange('')}>Clear search</button>}
        </StoreState> : <>
          <ul className="store-product-grid" role="list">{results.slice((page - 1) * pageSize, page * pageSize).map(product => <li key={product.slug}>
            <ProductCard {...props} product={product} active={selected === product.slug} open={openQuick} route={productPath(product, parentParams)} />
          </li>)}</ul>
          {pages > 1 && <nav className="store-pagination" aria-label="Catalogue pages">
            <button type="button" className="button button-secondary" disabled={page === 1} onClick={() => movePage(page - 1)}><ChevronLeft size={17} aria-hidden="true" />Previous</button>
            <span>Page {page} of {pages}</span>
            <button type="button" className="button button-secondary" disabled={page === pages} onClick={() => movePage(page + 1)}>Next<ChevronRight size={17} aria-hidden="true" /></button>
          </nav>}
        </>}
      </section>
      {quick.length > 0 && wide && <aside className="store-quick" aria-labelledby="store-quick-title" onKeyDown={event => {
        if (!props.cartOpen && !event.defaultPrevented && event.key === 'Escape') { event.preventDefault(); closeQuick(); }
      }}><div className="store-sheet-heading"><h2 id="store-quick-title">Product details</h2><button type="button" className="store-close" aria-label="Close product details" ref={close} onClick={closeQuick}><X size={22} aria-hidden="true" /></button></div>
        <ProductInformation {...props} key={`${selected}/${selectedVariant}`} variants={quick} initialVariant={selectedVariant} quickLink={productPath(quick[0], parentParams)} />
      </aside>}
    </div>
    {filtersOpen && <StoreSheet title="Filters" onClose={() => setFiltersOpen(false)} paused={props.cartOpen}><Filters {...filter} />
      <button className="button button-primary store-show-results" type="button" onClick={() => setFiltersOpen(false)}>Show {results.length} {results.length === 1 ? 'product' : 'products'}</button>
    </StoreSheet>}
    {quick.length > 0 && !wide && <StoreSheet title="Product details" onClose={closeQuick} paused={props.cartOpen}>
      <ProductInformation {...props} key={`${selected}/${selectedVariant}`} variants={quick} initialVariant={selectedVariant}
        quickLink={productPath(quick[0], parentParams)} cartProblem={props.quickViewCartProblem} />
    </StoreSheet>}
  </div>;
}

function ProductInformation({ variants, initialVariant, quickLink, cartProblem, ...props }: ProductActions & {
  variants: StoreProduct[];
  initialVariant?: string;
  quickLink?: string;
  cartProblem?: string;
}) {
  const [selection, setSelection] = useState(initialVariant ?? variants[0].variantId);
  const [quantity, setQuantity] = useState('1');
  const quantityId = useId();
  const selected = variants.find(product => product.variantId === selection) ?? variants[0];
  const count = Number(quantity);
  const goodQuantity = Number.isInteger(count) && count > 0 && count <= maxQuantity;
  const canAdd = !selected.restricted && selected.available;
  const pending = props.pendingVariantId === selected.variantId;
  const cartBusy = pending || props.cartBusy;
  const Title = quickLink ? 'h3' : 'h1';
  const [detailPath, detailQuery] = quickLink?.split('?') ?? [];
  const detailParams = new URLSearchParams(detailQuery);
  detailParams.set('sku', selected.variantId);
  const disclosures = [
    { label: 'Product description', value: selected.description },
    { label: 'Ingredients and formulation', value: selected.ingredients },
    { label: 'Precautions', value: selected.precautions },
    { label: 'Manufacturer information', value: selected.manufacturer },
  ].filter(item => item.value?.trim());

  return <article className={`store-information${quickLink ? ' store-information-quick' : ''}`}>
    <div className="store-information-media"><ProductImage product={selected} /></div>
    <div className="store-information-main">
      <p className="store-card-brand">{selected.brand || selected.manufacturer}</p>
      <Title>{selected.name}</Title>
      <dl className="store-information-attributes">
        {selected.formulation && <div><dt>Formulation</dt><dd>{selected.formulation}</dd></div>}
        {selected.packSize && <div><dt>Pack size</dt><dd>{selected.packSize}</dd></div>}
        {selected.manufacturer && <div><dt>Manufacturer</dt><dd>{selected.manufacturer}</dd></div>}
      </dl>
      {variants.length > 1 && <label className="store-variant-select">Choose a pack size<select value={selected.variantId} disabled={cartBusy} onChange={event => {
        setSelection(event.target.value);
        setQuantity('1');
      }}>{variants.map(product => <option key={product.variantId} value={product.variantId}>
        {product.packSize || product.formulation || product.name} · {storeMoney(product.priceMinor, product.currency)}
        {product.restricted ? ` · ${restrictionLabel(product)}` : !product.available ? ' · Out of stock' : ''}
      </option>)}</select></label>}
      <div className="store-information-price"><strong className="store-price">{storeMoney(selected.priceMinor, selected.currency)}</strong><Stock product={selected} /></div>
      {selected.restricted ? <div className="store-restriction"><BadgeCheck size={19} aria-hidden="true" /><div>
        <strong>{restrictionLabel(selected)}</strong>
        {selected.purchaseEligibility === 'prescription_required' && <Link to="/store/prescriptions">Prescription information <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div></div> : <>
        {canAdd && <div className="store-quantity"><label htmlFor={quantityId}>Quantity</label>
          <div><button type="button" className="store-close" aria-label="Decrease quantity" disabled={cartBusy || !goodQuantity || count <= 1}
            onClick={() => setQuantity(String(count - 1))}><Minus size={18} aria-hidden="true" /></button>
            <input id={quantityId} type="number" inputMode="numeric" min={1} max={maxQuantity} value={quantity} disabled={cartBusy}
              onChange={event => setQuantity(event.target.value)} />
            <button type="button" className="store-close" aria-label="Increase quantity" disabled={cartBusy || !goodQuantity || count >= maxQuantity}
              onClick={() => setQuantity(String(count + 1))}><Plus size={18} aria-hidden="true" /></button></div>
        </div>}
        <div className="store-purchase-actions"><button type="button" className="button button-primary store-add-button"
          disabled={!pending && (!canAdd || !goodQuantity || cartBusy)} aria-disabled={pending || undefined} aria-busy={pending || undefined}
          onClick={() => { if (!cartBusy && canAdd && goodQuantity) props.onAdd(selected, count); }}>
          {pending ? <><LoaderCircle size={17} aria-hidden="true" />Adding…</> : <><ShoppingBag size={17} aria-hidden="true" />{selected.available ? 'Add to cart' : 'Out of stock'}</>}
        </button>
          <WishlistButton product={selected} {...props} /></div>
      </>}
      {selected.restricted && <WishlistButton product={selected} {...props} />}
      {cartProblem && <p className="form-error" role="alert">{cartProblem}</p>}
      {quickLink && <Link className="store-full-link" to={`${detailPath}?${detailParams}`}>View full product details <ArrowRight size={16} aria-hidden="true" /></Link>}
    </div>
    {disclosures.length > 0 && <div className="store-disclosures">
      {disclosures.map(({ label, value }) => <details key={label} open={label === 'Product description' || undefined}>
        <summary>{label}<ChevronDown size={17} aria-hidden="true" /></summary><p>{value}</p>
      </details>)}
    </div>}
  </article>;
}

export function ProductDetails({ slug, ...props }: StorefrontProps & { slug: string }) {
  const [params] = useSearchParams();
  const variants = props.products.filter(product => product.slug === slug);
  const selectedVariant = params.get('sku') ?? undefined;
  const backParams = new URLSearchParams(params);
  backParams.delete('sku');
  const catalogue = backParams.size ? `${browsePath}?${backParams}` : browsePath;
  return <div className="storefront-width store-detail-page">
    <Link className="store-full-link" to={catalogue}><ArrowLeft size={18} aria-hidden="true" />Back to catalogue</Link>
    {props.loading || props.error || !variants.length ? <><h1>Product details</h1><StoreState {...props} empty="This product is not available in the published catalogue." /></>
      : <ProductInformation {...props} variants={variants} initialVariant={selectedVariant} key={`${slug}/${selectedVariant}`} />}
  </div>;
}
