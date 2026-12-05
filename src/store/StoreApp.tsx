import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Heart, Leaf, Search, ShoppingBag, UserRound, X } from 'lucide-react';
import { Link, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SignOut } from '../auth/AccountActions';
import { authStore } from '../auth/supabase';
import type { AuthState } from '../auth/session';
import { workspaceNames } from '../auth/roles';
import { ThemeControl } from '../ui/ThemeControl';
import { mergeCart, readCart, readCatalogue, readCustomer, readWishlist, setCartQuantity, setWishlist } from './data';
import { clearMergedGuestCart, readGuestCart, setGuestQuantity } from './guest-cart';
import { cartFlowPath, readCartReturn, storeBrowseDestination } from './cart-navigation';
import { CustomerSetup, StoreSignedIn, StoreSignIn, storeSignIn } from './StoreAccess';
import { AddressManager, Checkout, CustomerAccount, OrderHistory, PrescriptionShopping, PurchasePayments,
  StoreLoadError, StorePageTitle } from './StoreShopping';
import { ShoppingCartPage, StoreCartDrawer, type CartViewProps } from './StoreCart';
import { ProductCatalogue, ProductDetails, StoreHomepage } from './Storefront';
import { maxQuantity, storeMoney, type CartLine, type StoreCart, type StoreCustomer, type StoreProduct } from './types';
import { useStoreQuery } from './use-store-query';
import './store.css';

export default function StoreApp() {
  const session = useSyncExternalStore(authStore.subscribe, authStore.getSnapshot);
  return <StoreSession key={session.status === 'ready' ? session.account.userId : session.status} session={session} />;
}

function StoreSession({ session }: { session: AuthState }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const search = (params.get('q') ?? '').slice(0, 120);
  const [searchDraft, setSearchDraft] = useState(search);
  const [guest, setGuest] = useState(readGuestCart);
  const [profile, setProfile] = useState<StoreCustomer>();
  const [updatedCart, setUpdatedCart] = useState<StoreCart>();
  const [updatedSaved, setUpdatedSaved] = useState<StoreProduct[]>();
  const [busy, setBusy] = useState(false);
  const [pendingVariantId, setPendingVariantId] = useState<string>();
  const [cartProblem, setCartProblem] = useState<string>();
  const [wishlistProblem, setWishlistProblem] = useState<string>();
  const [added, setAdded] = useState<CartViewProps['added']>();
  const [recentProducts, setRecentProducts] = useState<StoreProduct[]>([]);
  const [mergeAdjustments, setMergeAdjustments] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openedFrom, setOpenedFrom] = useState<ReturnType<typeof readCartReturn>>();
  const drawer = useRef<HTMLDialogElement>(null);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const drawerTrigger = useRef<HTMLElement>();
  const closingTimer = useRef<number>();
  const main = useRef<HTMLElement>(null);
  const mutation = useRef(false);
  const activeLocation = useRef<string>();
  const accountId = session.status === 'ready' ? session.account.userId : undefined;
  const customerAccess = useStoreQuery(accountId, readCustomer);
  const customer = profile ?? customerAccess.data ?? undefined;
  const publicPage = location.pathname === '/store' || location.pathname === '/store/products';
  const catalogue = useStoreQuery(publicPage ? `catalogue/${search}` : undefined, signal => readCatalogue({ search }, signal));
  const guestProductIds = guest.items.map(item => item.variantId);
  const guestProducts = useStoreQuery(!customer && guestProductIds.length ? guestProductIds.join(',') : undefined,
    signal => readCatalogue({ variants: guestProductIds }, signal));
  const accountCart = useStoreQuery(customer?.id, async signal => {
    let pending = readGuestCart();
    if (!pending.items.length) return readCart(signal);
    const adjustments = new Set<string>();
    for (let attempt = 0; attempt < 3; attempt++) {
      const merged = await mergeCart(pending);
      // Concurrent edits retain their desired quantities. Store merge keeps the larger quantity per SKU.
      pending = clearMergedGuestCart(pending);
      if (signal.aborted) return merged;
      setGuest(pending);
      for (const adjustment of merged.adjustments ?? []) adjustments.add(adjustment);
      if (!pending.items.length) {
        setMergeAdjustments([...adjustments]);
        return merged;
      }
    }
    throw new Error('Your guest cart changed while signing in. Reload the cart to finish merging it.');
  });
  const saved = useStoreQuery(customer?.id, readWishlist);
  const wishlist = updatedSaved ?? saved.data ?? [];
  const cart = updatedCart ?? accountCart.data;
  const lines: CartLine[] = customer ? cart?.items ?? [] : guest.items.map(item => ({
    ...item, product: (guestProducts.data ?? (guestProducts.loading ? recentProducts : []))
      .find(product => product.variantId === item.variantId) ?? null,
  }));
  const cartLoading = customer ? accountCart.loading && !updatedCart : guestProducts.loading && lines.some(line => !line.product);
  const cartError = customer ? accountCart.error && !updatedCart : guestProducts.error;
  const canUseGuest = session.status === 'signed-out' || session.status === 'unavailable'
    || !!accountId && !customer && !customerAccess.loading && !customerAccess.error;
  const count = customer ? lines.reduce((total, line) => total + line.quantity, 0) : canUseGuest
    ? guest.items.reduce((total, line) => total + line.quantity, 0) : 0;
  const currentBrowse = storeBrowseDestination(location.pathname + location.search);
  const cartReturn = currentBrowse
    ? openedFrom?.destination === currentBrowse ? openedFrom : { destination: currentBrowse, scrollY: 0 }
    : readCartReturn(params);
  const cartTo = cartFlowPath('/store/cart', cartReturn);
  const checkoutTo = cartFlowPath('/store/checkout', cartReturn);

  useEffect(() => {
    document.title = 'Ayuzee Store';
    main.current?.focus({ preventScroll: true });
    return () => { document.title = 'Ayuzee · Ayurveda care and practice'; };
  }, [location.pathname]);
  useLayoutEffect(() => {
    activeLocation.current = location.key;
    setDrawerOpen(false);
    setAdded(undefined);
    const dialog = drawer.current;
    return () => {
      activeLocation.current = undefined;
      window.clearTimeout(closingTimer.current);
      closingTimer.current = undefined;
      drawerTrigger.current = undefined;
      dialog?.removeAttribute('data-closing');
      if (dialog?.open) dialog.close();
    };
  }, [location.key]);
  useEffect(() => { setSearchDraft(search); }, [search]);
  useEffect(() => {
    const synchronize = () => setGuest(readGuestCart());
    window.addEventListener('storage', synchronize);
    return () => window.removeEventListener('storage', synchronize);
  }, []);
  function rememberBrowse() {
    if (currentBrowse) setOpenedFrom({ destination: currentBrowse, scrollY: Math.min(999999, Math.round(window.scrollY)) });
  }

  function retryCart() {
    if (mutation.current) return;
    setCartProblem(undefined);
    if (customerAccess.error) customerAccess.retry();
    else if (customer) {
      setUpdatedCart(undefined);
      accountCart.retry();
    } else guestProducts.retry();
  }

  function openDrawer(trigger?: HTMLElement) {
    const dialog = drawer.current;
    if (!dialog || dialog.open) return;
    rememberBrowse();
    drawerTrigger.current = trigger ?? drawerButton.current ?? undefined;
    document.querySelector<HTMLDetailsElement>('.store-access-menu[open]')?.removeAttribute('open');
    dialog.showModal();
    setDrawerOpen(true);
  }

  function closeDrawer() {
    const dialog = drawer.current;
    if (!dialog?.open || closingTimer.current !== undefined) return;
    const finish = () => {
      closingTimer.current = undefined;
      dialog.removeAttribute('data-closing');
      dialog.close();
      setDrawerOpen(false);
      setAdded(undefined);
      const previous = drawerTrigger.current;
      drawerTrigger.current = undefined;
      (previous?.isConnected ? previous : drawerButton.current)?.focus({ preventScroll: true });
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
    else {
      dialog.setAttribute('data-closing', '');
      closingTimer.current = window.setTimeout(finish, 190);
    }
  }

  function searchFor(value: string) {
    const next = new URLSearchParams(location.pathname === '/store/products' ? params : undefined);
    if (value.trim()) next.set('q', value.trim().slice(0, 120));
    else next.delete('q');
    next.delete('page');
    next.delete('product');
    next.delete('sku');
    if (location.pathname === '/store/products') setParams(next);
    else navigate({ pathname: '/store/products', search: next.toString() });
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    searchFor(searchDraft);
  }

  async function act(operation: () => Promise<void>, onFailure: (message: string) => void) {
    if (mutation.current) return;
    mutation.current = true;
    setBusy(true);
    try { await operation(); }
    catch (reason) { onFailure(reason instanceof Error ? reason.message : 'Please try again.'); }
    finally { mutation.current = false; setBusy(false); setPendingVariantId(undefined); }
  }

  function changeQuantity(id: string, quantity: number, productToAdd?: StoreProduct) {
    if ((!customer && !canUseGuest) || mutation.current) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const routeKey = location.key;
    setCartProblem(undefined);
    setAdded(undefined);
    setPendingVariantId(productToAdd?.variantId);
    void act(async () => {
      if (customer) setUpdatedCart(await setCartQuantity(id, quantity));
      else {
        const next = setGuestQuantity(guest, id, quantity);
        const products = guestProducts.data ?? recentProducts;
        setRecentProducts(next.items.flatMap(item => {
          const product = item.variantId === productToAdd?.variantId ? productToAdd : products.find(entry => entry.variantId === item.variantId);
          return product ? [product] : [];
        }));
        setGuest(next);
      }
      if (productToAdd && routeKey === activeLocation.current) {
        setAdded({ variantId: productToAdd.variantId, name: productToAdd.name });
        openDrawer(trigger === document.body ? undefined : trigger);
      }
    }, setCartProblem);
  }

  function add(product: StoreProduct, quantity = 1) {
    if (!product.available || product.restricted) return;
    if (session.status === 'mfa') { navigate(storeSignIn(location.pathname)); return; }
    if (cartError || customer && cartLoading || !customer && !canUseGuest) {
      setCartProblem('Your cart isn’t ready yet. Open it to check its status and try again.');
      return;
    }
    const existing = (customer ? lines : guest.items).find(line => line.variantId === product.variantId)?.quantity ?? 0;
    if (!Number.isInteger(quantity) || quantity < 1 || existing + quantity > maxQuantity) {
      setCartProblem(`Choose a quantity that keeps this pack at ${maxQuantity} or fewer in your cart.`);
      return;
    }
    changeQuantity(product.variantId, existing + quantity, product);
  }

  function toggleWishlist(product: StoreProduct) {
    if (!customer) { navigate(accountId ? '/store/wishlist' : storeSignIn('/store/wishlist')); return; }
    if (mutation.current) return;
    setWishlistProblem(undefined);
    void act(async () => {
      setUpdatedSaved(await setWishlist(product.variantId, !wishlist.some(item => item.variantId === product.variantId)));
    }, setWishlistProblem);
  }

  function customerOnly(children: (account: StoreCustomer) => ReactNode) {
    return <StoreSignedIn session={session}>
      {customerAccess.loading ? <p role="status">Loading your shopping profile…</p>
        : customerAccess.error ? <StoreLoadError retry={customerAccess.retry} />
          : customer ? children(customer) : <CustomerSetup onReady={setProfile} />}
    </StoreSignedIn>;
  }

  const roles = session.status === 'ready' ? session.account.roles : [];
  const workspaces = roles.filter(role => role === 'patient' || role === 'doctor' || role === 'therapist');
  const links = workspaces.map(role => <Link key={role} to={`/workspace/${role}`}>{workspaceNames[role]} dashboard</Link>);
  const storefront = { products: catalogue.data ?? [], loading: catalogue.loading, error: catalogue.error,
    retry: catalogue.retry, search, onSearchChange: searchFor, onAdd: add, onWishlist: toggleWishlist,
    wishlist: new Set(wishlist.map(item => item.variantId)), pendingVariantId, cartBusy: busy, cartOpen: drawerOpen,
    quickViewCartProblem: cartProblem };
  const cartView: CartViewProps = {
    lines: customer || canUseGuest ? lines : [],
    currency: cart?.currency,
    loading: cartLoading || session.status === 'loading' || !!accountId && customerAccess.loading,
    busy, onQuantity: changeQuantity, problem: cartProblem, loadError: !!cartError || customerAccess.error,
    onRetry: retryCart,
    added,
  };
  const visibleProblem = wishlistProblem ?? (location.pathname === '/store/cart' || drawerOpen ? undefined : cartProblem);

  return <div className="store-shell">
    <header className="store-header">
      <div className="store-width store-header-inner">
        <Link className="brand store-brand" to="/store" aria-label="Ayuzee Store home">
          <span className="brand-symbol"><Leaf size={21} aria-hidden="true" /></span>
          <span>ayuzee<span className="brand-dot">.</span><small>store</small></span>
        </Link>
        <form role="search" aria-label="Store catalogue" className="store-search" onSubmit={submitSearch}>
          <label htmlFor="store-search-input" className="visually-hidden">Search store products</label>
          <input id="store-search-input" type="search" maxLength={120} placeholder="Search medicines, brands and wellness products"
            value={searchDraft} onChange={event => setSearchDraft(event.target.value)} />
          <button type="submit" aria-label="Search"><Search size={21} aria-hidden="true" /></button>
        </form>
        <nav className="store-header-actions" aria-label="Store navigation">
          <Link className="store-healthcare" to="/">Healthcare <ArrowUpRight size={15} aria-hidden="true" /></Link>
          <ThemeControl />
          <Link className="store-icon-button store-header-wishlist" to="/store/wishlist" aria-label="Wishlist"><Heart size={21} aria-hidden="true" /></Link>
          <button type="button" className="store-icon-button" ref={drawerButton} aria-haspopup="dialog"
            onClick={event => { setAdded(undefined); openDrawer(event.currentTarget); }} aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}>
            <ShoppingBag size={21} aria-hidden="true" />{count > 0 && <span className="store-cart-badge" key={count} aria-hidden="true">{count}</span>}
          </button>
          <details className="store-access-menu" onKeyDown={event => {
            if (event.key === 'Escape' && event.currentTarget.open) {
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }
          }}>
            <summary aria-label="Store account menu" onClick={rememberBrowse}><UserRound size={19} aria-hidden="true" /><span>My account</span></summary>
            <div className="store-access-popover" onClick={event => {
              if (event.target instanceof Element && event.target.closest('a')) event.currentTarget.closest('details')!.open = false;
            }}>
              {session.status === 'ready' ? <>
                <Link to="/store/account">My account</Link><Link to="/store/orders">My orders</Link>
                <Link to={cartTo} onClick={event => {
                  if (!currentBrowse || event.button || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
                  event.preventDefault();
                  navigate(cartFlowPath('/store/cart', { destination: currentBrowse, scrollY: Math.min(999999, Math.round(window.scrollY)) }));
                }}>My cart</Link><Link to="/store/wishlist">Wishlist</Link>
                <Link to="/store/account/addresses">Delivery addresses</Link><Link to="/store/account/payments">Purchase payments</Link>
                {roles.includes('patient') && <Link to="/store/prescriptions">My prescriptions</Link>}
                {links}
                <SignOut />
              </> : <>
                <Link to={storeSignIn(location.pathname + location.search)}>Sign in</Link>
                <Link to="/store/register">Create a customer account</Link>
                <Link to="/store/wishlist">Wishlist</Link><Link to="/">Healthcare</Link>
              </>}
            </div>
          </details>
        </nav>
      </div>
    </header>
    <main id="main-content" className="store-width store-main" ref={main} tabIndex={-1}>
      {visibleProblem && <p className="store-feedback form-error" role="alert">
        {visibleProblem}<button type="button" className="store-icon-button" onClick={() => { setCartProblem(undefined); setWishlistProblem(undefined); }} aria-label="Dismiss message"><X size={18} aria-hidden="true" /></button>
      </p>}
      {mergeAdjustments.length > 0 && <p className="store-feedback" role="status">
        {mergeAdjustments.join(' ')}
        <button type="button" className="store-icon-button" onClick={() => setMergeAdjustments([])} aria-label="Dismiss cart merge details"><X size={18} aria-hidden="true" /></button>
      </p>}
      <Routes>
        <Route index element={<StoreHomepage {...storefront} />} />
        <Route path="products" element={<ProductCatalogue {...storefront} />} />
        <Route path="products/:slug" element={<StoreProductRoute {...storefront} />} />
        <Route path="sign-in" element={<StoreSignIn session={session} register={false} />} />
        <Route path="register" element={<StoreSignIn session={session} register />} />
        <Route path="cart" element={<ShoppingCartPage {...cartView} added={undefined} storeTo={cartReturn.destination} checkoutTo={checkoutTo}
          storeState={{ storeCartScrollY: cartReturn.scrollY }} />} />
        <Route path="account" element={customerOnly(account => <CustomerAccount customer={account} workspaceLinks={links} />)} />
        <Route path="checkout" element={customerOnly(account => cartLoading ? <p role="status">Loading your cart…</p>
          : cartError ? <StoreLoadError retry={accountCart.retry} /> : <Checkout customer={account} lines={lines} cartTo={cartTo} />)} />
        <Route path="account/addresses" element={customerOnly(account => <AddressManager customer={account} />)} />
        <Route path="account/payments" element={customerOnly(account => <PurchasePayments customer={account} />)} />
        <Route path="orders" element={customerOnly(account => <OrderHistory customer={account} />)} />
        <Route path="orders/:orderId" element={customerOnly(account => <OrderHistory customer={account} details />)} />
        <Route path="orders/:orderId/confirmation" element={customerOnly(account => <OrderHistory customer={account} details confirmation workspaceLinks={links} />)} />
        <Route path="wishlist" element={customerOnly(() => <>
          <StorePageTitle title="Wishlist" />
          {saved.loading && <p role="status">Loading wishlist…</p>}
          {saved.error && <StoreLoadError retry={saved.retry} />}
          {saved.data?.length === 0 && !wishlist.length && <p>No saved products yet.</p>}
          <div className="store-account-grid">{wishlist.map(product => <article className="store-panel" key={product.variantId}>
            <h2><Link to={`/store/products/${product.slug}`}>{product.name}</Link></h2>
            <p>{product.packSize} · {storeMoney(product.priceMinor, product.currency)}</p>
            <div className="store-action-row">
              {product.available && !product.restricted && <button type="button" className="button button-primary"
                onClick={() => add(product)} disabled={busy} aria-label={pendingVariantId === product.variantId ? undefined : `Add ${product.name} to cart`}>
                {pendingVariantId === product.variantId ? 'Adding…' : 'Add to cart'}
              </button>}
              <button type="button" className="store-text-button" onClick={() => toggleWishlist(product)} disabled={busy}>Remove from wishlist</button>
            </div>
          </article>)}</div>
        </>)} />
        <Route path="prescriptions" element={<StoreSignedIn session={session}>
          {accountId && roles.includes('patient') ? <PrescriptionShopping accountId={accountId} onAdd={add}
            pendingVariantId={pendingVariantId} cartBusy={busy} /> :
            <section className="store-panel"><h1>Prescription shopping</h1>
              <p>Released prescriptions are available from eligible patient accounts.</p>
            </section>}
        </StoreSignedIn>} />
        <Route path="*" element={<section className="store-panel"><h1>Page unavailable</h1><Link to="/store">Go to the store</Link></section>} />
      </Routes>
    </main>
    <footer className="store-footer"><div className="store-width store-split">
      <Link className="brand" to="/store">ayuzee<span className="brand-dot">.</span>store</Link>
      <nav aria-label="Store footer"><Link to="/store/products">Browse products</Link><Link to="/store/account">My account</Link><Link to="/">Healthcare</Link></nav>
    </div></footer>
    <StoreCartDrawer {...cartView} dialogRef={drawer} onClose={closeDrawer} cartTo={cartTo} checkoutTo={checkoutTo} />
  </div>;
}

function StoreProductRoute(props: Omit<Parameters<typeof ProductDetails>[0], 'slug'>) {
  const { slug = '' } = useParams();
  const result = useStoreQuery(slug, signal => readCatalogue({ slug }, signal));
  return <ProductDetails {...props} slug={slug} products={result.data ?? []} loading={result.loading}
    error={result.error} retry={result.retry} />;
}
